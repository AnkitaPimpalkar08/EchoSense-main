"use client";

import { useState, useEffect, useRef } from "react";
import { ESC50_EMOJI_MAP } from "~/constants";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import ColourScale from "~/components/ColourScale";
import FeatureMap from "~/components/FeatureMap";
import Waveform from "~/components/WaveForm";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Upload, X, Sun, Moon, Volume2, Play, Pause, AlertCircle, CheckCircle } from "lucide-react";

interface Prediction { class: string; confidence: number; }
interface LayerData { shape: number[]; values: number[][]; }
interface VisualizationData { [layerName: string]: LayerData; }
interface WaveformData { values: number[]; sample_rate: number; duration: number; }
interface ApiResponse {
  predictions: Prediction[];
  visualization: VisualizationData;
  input_spectrogram: LayerData;
  waveform: WaveformData;
}

const getEmojiForClass = (className: string): string => ESC50_EMOJI_MAP[className] || "🔈";

function splitLayers(visualization: VisualizationData) {
  const main: [string, LayerData][] = [];
  const internals: { [key: string]: [string, LayerData][] } = {};
  for (const [name, data] of Object.entries(visualization)) {
    if (!name.includes(".")) main.push([name, data]);
    else {
      const [parent] = name.split(".");
      if (parent) {
        if (!internals[parent]) internals[parent] = [];
        internals[parent]!.push([name, data]);
      }
    }
  }
  return { main, internals };
}

const useTheme = () => {
  const [theme, setTheme] = useState("dark");
  useEffect(() => {
    const storedTheme = localStorage.getItem("theme") || "dark";
    setTheme(storedTheme);
  }, []);

  useEffect(() => {
    document.documentElement.classList.remove("light", "dark");
    document.documentElement.classList.add(theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  const toggleTheme = () => setTheme(theme === "light" ? "dark" : "light");

  return { theme, toggleTheme };
};

const WaveformLoader = () => (
  <div className="flex items-center justify-center space-x-1.5">
    {[...Array(5)].map((_, i) => (
      <motion.div
        key={i}
        className="w-1.5 h-12 bg-indigo-400 rounded-full"
        animate={{ scaleY: [1, 1.5, 1], transition: { duration: 0.8, repeat: Infinity, delay: i * 0.15 } }}
      />
    ))}
  </div>
);

export default function HomePage() {
  const [vizData, setVizData] = useState<ApiResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const { theme, toggleTheme } = useTheme();

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    handleReset();
    setFileName(file.name);
    setIsLoading(true);

    const fileUrl = URL.createObjectURL(file);
    setAudioUrl(fileUrl);

    const reader = new FileReader();
    reader.readAsArrayBuffer(file);
    reader.onload = async () => {
      try {
        const arrayBuffer = reader.result as ArrayBuffer;
        const base64string = btoa(
          new Uint8Array(arrayBuffer).reduce((data, byte) => data + String.fromCharCode(byte), "")
        );
        const url = process.env.NEXT_PUBLIC_MODAL_API_URL;
        const response = await fetch(
          `${url}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ audio_data: base64string }),
          }
        );
        if (!response.ok) throw new Error(`API Error: ${response.statusText}`);
        const data: ApiResponse = await response.json();
        setVizData(data);
        setSuccess("Analysis complete!");
      } catch (err) {
        setError(err instanceof Error ? err.message : "An unknown error occurred.");
      } finally {
        setIsLoading(false);
      }
    };
    reader.onerror = () => {
      setError("Failed to read the file.");
      setIsLoading(false);
    };
  };

  const handleReset = () => {
    setVizData(null);
    setIsLoading(false);
    setFileName("");
    setError(null);
    setSuccess(null);
    setIsPlaying(false);
    setCurrentTime(0);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.src = "";
    }
  };

  const togglePlayback = () => {
    if (!audioRef.current || !audioUrl) return;
    if (audioRef.current.paused) {
      audioRef.current.play().catch((err) => {
        setError("Failed to play audio: " + err.message);
      });
    } else {
      audioRef.current.pause();
    }
  };

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };
    const handlePlay = () => {
      setIsPlaying(true);
    };
    const handlePause = () => {
      setIsPlaying(false);
    };
    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("play", handlePlay);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("ended", handleEnded);

    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("ended", handleEnded);
    };
  }, [audioUrl]);

  const { main, internals } = vizData ? splitLayers(vizData.visualization) : { main: [], internals: {} };

  const cardVariants = {
    hidden: { opacity: 0, y: 30 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" } },
  };

  return (
    <TooltipProvider>
      <main className="min-h-screen w-full bg-white dark:bg-neutral-950 transition-colors duration-500">
        <div className="fixed inset-0 z-0 h-full w-full bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px]"></div>
        <div className="fixed inset-0 z-[-1] bg-[radial-gradient(circle_farthest-side,rgba(124,58,237,0.15),rgba(255,255,255,0))] dark:bg-[radial-gradient(circle_farthest-side,rgba(124,58,237,0.1),rgba(0,0,0,0))]"></div>

        <div className="relative mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
          <header className="flex justify-between items-center mb-12">
            <div className="flex items-center space-x-2">
              <Volume2 className="text-indigo-500" />
              <h1 className="text-xl font-bold text-neutral-800 dark:text-neutral-200">AudioScan</h1>
            </div>
            <Button variant="ghost" size="icon" onClick={toggleTheme}>
              <Sun className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
              <Moon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
            </Button>
          </header>

          <AnimatePresence>
            {!vizData && !isLoading && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="text-center"
              >
                <h2 className="text-4xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100 sm:text-5xl">
                  CNN Audio Visualizer
                </h2>
                <p className="mt-4 text-lg text-neutral-600 dark:text-neutral-400">
                  Upload a WAV file to see the model's predictions and feature maps.
                </p>
                <div className="mt-8 flex justify-center">
                  <Button asChild size="lg">
                    <label htmlFor="file-upload" className="cursor-pointer">
                      <Upload className="mr-2 h-5 w-5" /> Upload Audio
                      <input
                        id="file-upload"
                        type="file"
                        className="sr-only"
                        accept=".wav"
                        onChange={handleFileChange}
                      />
                    </label>
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {(error || success) && (
              <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="fixed top-5 right-5 z-50"
              >
                <div
                  className={`flex items-center space-x-2 rounded-lg p-3 text-white ${error ? "bg-red-500" : "bg-green-500"}`}
                >
                  {error ? <AlertCircle size={20} /> : <CheckCircle size={20} />}
                  <span>{error || success}</span>
                  <button
                    onClick={() => {
                      setError(null);
                      setSuccess(null);
                    }}
                  >
                    <X size={18} />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {isLoading && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center py-12"
            >
              <WaveformLoader />
              <p className="mt-4 font-semibold text-neutral-700 dark:text-neutral-300">
                Analyzing <Badge variant="secondary">{fileName}</Badge>
              </p>
            </motion.div>
          )}

          <AnimatePresence>
            {vizData && (
              <motion.div
                className="mt-12 space-y-8"
                initial="hidden"
                animate="visible"
                variants={{ visible: { transition: { staggerChildren: 0.1 } } }}
              >
                <motion.div
                  variants={cardVariants}
                  className="flex justify-between items-center"
                >
                  <h3 className="text-2xl font-bold text-neutral-800 dark:text-neutral-200">
                    Results for <Badge variant="secondary">{fileName}</Badge>
                  </h3>
                  <Button variant="outline" onClick={handleReset}>
                    <X className="mr-2 h-4 w-4" /> Start Over
                  </Button>
                </motion.div>

                <motion.div variants={cardVariants} className="group">
                  <Card>
                    <CardHeader>
                      <CardTitle>Top Predictions</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {vizData.predictions.slice(0, 3).map((pred, i) => (
                        <PredictionBar key={pred.class} prediction={pred} isTop={i === 0} />
                      ))}
                    </CardContent>
                  </Card>
                </motion.div>

                <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
                  <motion.div variants={cardVariants} className="group">
                    <Card>
                      <CardHeader>
                        <CardTitle>Input Spectrogram</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <FeatureMap
                          data={vizData.input_spectrogram.values}
                          title={`${vizData.input_spectrogram.shape.join(" × ")}`}
                          spectogram
                        />
                        <div className="mt-8 flex justify-end">
                          <ColourScale width={200} height={10} min={-1} max={1} />
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                  <motion.div variants={cardVariants} className="group">
                    <Card>
                      <CardHeader className="flex flex-row items-center justify-between">
                        <CardTitle>Audio Waveform</CardTitle>
                        {audioUrl && (
                          <>
                            <audio ref={audioRef} src={audioUrl} preload="auto" />
                            <Button variant="ghost" size="icon" onClick={togglePlayback}>
                              {isPlaying ? <Pause size={20} /> : <Play size={20} />}
                            </Button>
                          </>
                        )}
                      </CardHeader>
                      <CardContent>
                        <Waveform
                          data={vizData.waveform.values}
                          title={`${vizData.waveform.duration.toFixed(2)}s @ ${vizData.waveform.sample_rate / 1000}kHz`}
                          currentTime={currentTime}
                          duration={vizData.waveform.duration}
                        />
                      </CardContent>
                    </Card>
                  </motion.div>
                </div>

                <motion.div variants={cardVariants} className="group">
                  <Card>
                    <CardHeader>
                      <CardTitle>Convolutional Layer Feature Maps</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                        {main.map(([name, data]) => (
                          <div key={name} className="space-y-4">
                            <FeatureMap data={data.values} title={name} />
                            {internals[name] && (
                              <div className="max-h-60 space-y-3 overflow-y-auto rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 p-3">
                                {internals[name].sort(([a], [b]) => a.localeCompare(b)).map(([layerName, layerData]) => (
                                  <FeatureMap
                                    key={layerName}
                                    data={layerData.values}
                                    title={layerName.replace(`${name}.`, "")}
                                    internal
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                      <div className="mt-8 flex justify-end">
                        <ColourScale width={200} height={10} min={-1} max={1} />
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </TooltipProvider>
  );
}

const PredictionBar = ({ prediction, isTop }: { prediction: Prediction; isTop: boolean }) => (
  <Tooltip>
    <TooltipTrigger className="w-full text-left group">
      <div
        className={`relative p-3 rounded-lg transition-all ${isTop ? "bg-indigo-50 dark:bg-indigo-950/50" : "bg-neutral-100 dark:bg-neutral-900"}`}
      >
        {isTop && (
          <motion.div
            layoutId="highlight"
            className="absolute inset-0 rounded-lg border-2 border-indigo-500 animate-pulse"
          />
        )}
        <div className="flex justify-between items-center mb-1.5">
          <span className="font-semibold text-neutral-800 dark:text-neutral-200">
            {getEmojiForClass(prediction.class)} {prediction.class.replaceAll("-", " ")}
          </span>
          <span className="font-mono text-sm text-neutral-700 dark:text-neutral-300">
            {(prediction.confidence * 100).toFixed(1)}%
          </span>
        </div>
        <div className="w-full bg-neutral-200 dark:bg-neutral-700 rounded-full h-2 overflow-hidden">
          <motion.div
            className={`h-full rounded-full ${isTop ? "bg-indigo-500" : "bg-neutral-400 dark:bg-neutral-500"}`}
            initial={{ width: 0 }}
            animate={{ width: `${prediction.confidence * 100}%` }}
            transition={{ duration: 0.8, ease: "easeOut" }}
          />
        </div>
      </div>
    </TooltipTrigger>
    <TooltipContent>
      <p>Confidence: {(prediction.confidence * 100).toFixed(4)}%</p>
    </TooltipContent>
  </Tooltip>
);