# EchoSense

**A Deep Learning System for Environmental Sound Classification**

EchoSense is a complete deep-learning pipeline designed for environmental sound classification. It handles the full workflow—from audio preprocessing to training a ResNet-based model—and provides rich visualizations to help users understand how the network learns. The project focuses not only on accuracy but also on interpretability, offering tools to inspect spectrograms, intermediate CNN layers, and training curves.

---

## 👥 Team Members

- **Samarth Shete** - G25186980 [@samarthshete](https://github.com/samarthshete)
- **Ankita Vilas Pimpalkar** - G28010583, ankitavilas.pimpalkar@gwmail.gwu.edu, [@AnkitaPimpalkar08](https://github.com/AnkitaPimpalkar08)

---

## ✨ Project Highlights

- End-to-end workflow for environmental sound classification
- Automatic conversion of raw audio into mel-spectrograms
- ResNet-inspired CNN architecture for robust feature extraction
- Visualizations for:
  - Waveforms
  - Spectrograms
  - Intermediate CNN feature maps
  - TensorBoard metrics
- Interactive interface for uploading and classifying sounds
- Clean, modular codebase suitable for research, experimentation, and extension

---

## 📸 Demo Screenshots

### 1. Application Home
Simple interface allowing users to upload audio files and run real-time classification.

### 2. Prediction Output
Displays the top predicted class along with probability scores, giving clear insight into the model's decision.

### 3. Waveform & Mel-Spectrogram View
This section demonstrates how audio is transformed:
- **Waveform** → raw amplitude over time
- **Mel-Spectrogram** → frequency-based representation used as CNN input

These visualizations help explain the preprocessing pipeline.

### 4. CNN Feature Maps
Visualizes intermediate activations from the CNN. These feature maps show what patterns the model captures at different depths.

### 5. Model Architecture
Highlights the residual CNN backbone. Residual connections help avoid vanishing gradients and support deeper, more expressive networks.

### 6. Training Dashboard (TensorBoard)
Live training analytics including:
- Training and validation loss
- Accuracy
- Convergence behavior

These metrics assist in evaluating and debugging performance.

---

## ⚙️ Main Features

- Audio preprocessing & mel-spectrogram generation
- Residual CNN architecture for classification
- Intermediate layer visualization
- TensorBoard integration
- Clean UI for real-time predictions
- Organized, extensible code structure

---

## 🚀 How to Use

### Train the Model (Modal required)

```bash
modal run model.py
modal run train.py
modal deploy train.py
modal run main.py
```

This will:
- Preprocess audio files
- Train the ResNet-based CNN
- Log metrics to TensorBoard
- Launch the interactive inference interface
