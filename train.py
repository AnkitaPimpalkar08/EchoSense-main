from pathlib import Path
import sys
import modal
import torch
from torch.utils.data import Dataset, DataLoader
import torch.nn as nn
import pandas as pd
import torchaudio
import torchaudio.transforms as T  # transform audio files to mel spectograms
from model import AudioCNN
import torch.optim as optim
from torch.optim.lr_scheduler import OneCycleLR
from tqdm import tqdm
import numpy as np
from torch.utils.tensorboard import SummaryWriter
app = modal.App("audio-cnn")

image = (modal.Image.debian_slim()
         .pip_install(
    "torch==2.7.1+cu118",
    "torchaudio==2.7.1+cu118",
    "pandas",
    "tqdm",
    "numpy",
    "tensorboard",
    "pydantic",
    "soundfile",
    extra_index_url="https://download.pytorch.org/whl/cu118"
)
    .pip_install_from_requirements("requirements.txt")
    .apt_install(["wget", "unzip", "ffmpeg", "libsndfile1"])
    .run_commands([
        "cd /tmp && wget https://github.com/karolpiczak/ESC-50/archive/master.zip -O esc50.zip",
        "cd /tmp && unzip esc50.zip",
        "mkdir -p /opt/esc50-data",
        "cp -r /tmp/ESC-50-master/* /opt/esc50-data/",
        "rm -rf /tmp/esc50.zip /tmp/ESC-50-master"
    ])
    .add_local_python_source("model"))

volume = modal.Volume.from_name("esc50-data", create_if_missing=True)
model_volume = modal.Volume.from_name("esc-model", create_if_missing=True)


class ESC50Dataset(Dataset):
    def __init__(self, data_dir, metadata_file, split="train", transform=None):
        super().__init__()
        self.data_dir = Path(data_dir)
        self.metadata = pd.read_csv(metadata_file)
        self.split = split
        self.transform = transform

        if split == "train":
            self.metadata = self.metadata[self.metadata['fold'] != 5]
        else:
            self.metadata = self.metadata[self.metadata['fold'] == 5]

        self.classes = sorted(self.metadata['category'].unique())
        self.class_to_idx = {cls: idx for idx, cls in enumerate(self.classes)}
        # just adding a class label for each of the distinct 50 sound categories (dog,cat,thunder,etc)
        self.metadata['label'] = self.metadata['category'].map(self.class_to_idx)

    # just overriding len specifically for metadata

    def __len__(self):
        return len(self.metadata)

    def __getitem__(self, idx):
        row = self.metadata.iloc[idx]
        audio_path = self.data_dir / "audio" / row["filename"]

        waveform, sample_rate = torchaudio.load(audio_path)
        # just to keep audio single channeled (mono) and retain the 2d shape of the tensor (now-> (1,sample_rate))
        if waveform.shape[0] > 1:
            waveform = torch.mean(waveform, dim=0, keepdim=True)

        if self.transform:
            spectogram = self.transform(waveform)
        else:
            spectogram = waveform
        return spectogram, row["label"]


def mixup_data(x, y):
    lam = np.random.beta(0.2, 0.2)
    # to generate the value of lam closer to one so that lam and (1-lam) works well

    # batch size gives the number of samples in the x (samples,channels,height,width) (remember the tensor)
    batch_size = x.size(0)
    index = torch.randperm(batch_size).to(x.device)
    # creating pairs of x(0 to bs-1) with random values of x creating using randperm.. index is a permutation here

    mixed_x = lam*x + (1-lam)*x[index, :]
    y_a, y_b = y, y[index]

    return mixed_x, y_a, y_b, lam


def mixup_criterion(criterion, pred, y_a, y_b, lam):
    # calculate loss if sound was 100% of the either original audios
    # pred is coming form mixed samples, ya yb are true labels.. so loss is calculated as weighed according to this only

    # criterion returns the loss wrt true labels, mix loss is returned as weighted sum of both losses
    mixup_loss = lam*criterion(pred, y_a) + (1-lam)*criterion(pred, y_b)
    return mixup_loss


@app.function(image=image, gpu="A10G", volumes={"/data": volume, "/models": model_volume}, timeout=60*60*3)
def train():

    from datetime import datetime
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")

    log_dir = f'/models/tensorboard_logs/run_{timestamp}'
    writer = SummaryWriter(log_dir)
    esc50_dir = Path("/opt/esc50-data")
    train_transform = nn.Sequential(
        T.MelSpectrogram(
            sample_rate=22500,
            n_fft=1024,
            hop_length=512,
            n_mels=128,
            f_min=0,
            f_max=11025
        ),
        T.AmplitudeToDB(),
        # like dropout layer in neural networks
        T.FrequencyMasking(freq_mask_param=30),
        T.TimeMasking(time_mask_param=80)
    )

    val_transform = nn.Sequential(
        T.MelSpectrogram(
            sample_rate=22500,
            n_fft=1024,
            hop_length=512,
            n_mels=128,
            f_min=0,
            f_max=11025
        ),
        T.AmplitudeToDB(),

    )

    train_dataset = ESC50Dataset(data_dir=esc50_dir, metadata_file=esc50_dir/"meta"/"esc50.csv",
                                 split="train", transform=train_transform)
    val_dataset = ESC50Dataset(data_dir=esc50_dir, metadata_file=esc50_dir/"meta"/"esc50.csv",
                               split="test", transform=val_transform)

    # to call my overriden len method, used f string instead of orig method
    print(f"training samples : {len(train_dataset)}")
    print(f"val samples : {len(val_dataset)}")

    train_dataloader = DataLoader(train_dataset, batch_size=32, shuffle=True)
    test_dataloader = DataLoader(val_dataset, batch_size=32, shuffle=False)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = AudioCNN(num_classes=len(train_dataset.classes))
    model.to(device)

    num_epochs = 100
    # label smoothing is done to prevent model being overconfident (1,0) -> (0.95,0.05)
    criterion = nn.CrossEntropyLoss(label_smoothing=0.1)

    optimizer = optim.AdamW(model.parameters(), lr=0.0005, weight_decay=0.01)

    scheduler = OneCycleLR(
        optimizer,
        max_lr=0.002,
        epochs=num_epochs,
        steps_per_epoch=len(train_dataloader),
        pct_start=0.1

    )

    best_accuracy = 0.0

    print("starting training")

    for epoch in range(num_epochs):
        model.train()
        epoch_loss = 0.0

        progress_bar = tqdm(train_dataloader, desc=f'Epoch {epoch+1}/{num_epochs}')

        for data, target in progress_bar:
            data, target = data.to(device), target.to(device)

            # data mixing op, as training data is high quality, to make the model better

            if np.random.random() > 0.7:
                data, target_a, target_b, lam = mixup_data(data, target)
                output = model(data)  # true y
                # criterion is cross entropy loss
                loss = mixup_criterion(criterion, output, target_a, target_b, lam)
            else:
                output = model(data)
                loss = criterion(output, target)

            optimizer.zero_grad()  # reset gradients
            loss.backward()  # backprop
            optimizer.step()  # updates parameters
            scheduler.step()  # updates learning rate

            epoch_loss += loss.item()  # extract num value from tensor
            progress_bar.set_postfix({'Loss': f'{loss.item():.4f}'})

        # avg loss per epoch within the given batch
        avg_epoch_loss = epoch_loss/len(train_dataloader)

        writer.add_scalar('Loss/Train', avg_epoch_loss, epoch)
        writer.add_scalar('Learning_Rate', optimizer.param_groups[0]['lr'], epoch)

        # validation after each epoch
        model.eval()
        # no dropout layers and now running normalization instead of batch norm

        correct = 0
        total_samples = 0
        val_loss = 0

        with torch.no_grad():  # dont change wt and bias here

            for data, target in test_dataloader:
                data, target = data.to(device), target.to(device)

                outputs = model(data)
                loss = criterion(outputs, target)
                # already this is the average loss only
                val_loss += loss.item()

                # returns the max value and the index
                # we need the index here
                _, predicted = torch.max(outputs.data, 1)
                # this adds the batch size after each epoch
                total_samples += target.size(0)

                correct += (predicted == target).sum().item()

        accuracy = 100*correct/total_samples
        # val loss -> avg loss per batch, then divided again to get avg loss for all batches for 1 epoch

        avg_val_loss = val_loss/len(test_dataloader)

        writer.add_scalar('Loss/Validation', avg_val_loss, epoch)
        writer.add_scalar('Accuracy/Validation', accuracy, epoch)

        print(
            f'Epoch {epoch+1} : Loss: {avg_epoch_loss:.4f}, Val Loss: {avg_val_loss:.4f}, Accuracy: {accuracy:.2f}%')

        if accuracy > best_accuracy:
            best_accuracy = accuracy
            torch.save({
                'model_state_dict': model.state_dict(),  # contains all curr wts and bs of model
                'accuracy': accuracy,
                'epoch': epoch,
                'classes': train_dataset.classes,
                # saves classes for future model inference
                # 0 = cat, 1= dog ,etc
            }, '/models/best_model.pth')  # pth is pytorch checkpoint

            print(f'New best model saved : {accuracy:.2f}%')

    writer.close()
    print(f'Training completed , best accuracy : {best_accuracy:.2f}%')


@app.local_entrypoint()
def main():
    train.remote()
