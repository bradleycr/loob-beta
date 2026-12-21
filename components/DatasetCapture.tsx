'use client';
import React, { useRef, useState, useEffect } from 'react';
import Webcam from 'react-webcam';
import { modelManager } from '@/lib/model';
import * as tf from '@tensorflow/tfjs';

interface DatasetCaptureProps {
  onStatusChange: (status: 'idle' | 'recording' | 'processing') => void;
  onSaveComplete: () => void;
}

interface BallLabel {
  x: number;
  y: number;
  isVisible: boolean;
  width: number;
  height: number;
  boundingPoints?: { x: number; y: number }[];
}

interface FrameLabel {
  orange: BallLabel | null;
  white: BallLabel | null;
}

const FRAME_INTERVAL = 100; // Capture every 100ms (10fps)
const BBOX_SIZE = 0.05; // 5% of frame size
const EXTRACT_EVERY = 3; // Use every 3rd frame

export default function DatasetCapture({ onStatusChange, onSaveComplete }: DatasetCaptureProps) {
  const webcamRef = useRef<Webcam>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [capturedFrames, setCapturedFrames] = useState<string[]>([]);
  const [labels, setLabels] = useState<FrameLabel[]>([]);
  const [countdown, setCountdown] = useState(30);
  const [recordingTime, setRecordingTime] = useState(0);
  const recordingInterval = useRef<NodeJS.Timeout | undefined>(undefined);
  const frames = useRef<string[]>([]);
  const [availableModels, setAvailableModels] = useState<Array<{id: string, name: string}>>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>('');
  const [isAutoLabeling, setIsAutoLabeling] = useState(false);
  const [selectedBall, setSelectedBall] = useState<'orange' | 'white'>('orange');
  const [latestModel, setLatestModel] = useState<{id: string, name: string} | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [showTutorial, setShowTutorial] = useState(true);
  const [currentFrameIndex, setCurrentFrameIndex] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);

  const videoConstraints = {
    width: 1280,
    height: 720,
    facingMode: "user",
    frameRate: 30
  };

  useEffect(() => {
    onStatusChange(isRecording ? 'recording' : 'idle');
  }, [isRecording, onStatusChange]);

  // Load available models
  useEffect(() => {
    const loadModels = async () => {
      const models = await modelManager.listModels();
      setAvailableModels(models.map(m => ({ id: m.id, name: m.name })));
    };
    loadModels();
  }, []);

  // Load latest model
  useEffect(() => {
    const loadLatestModel = async () => {
      const models = await modelManager.listModels();
      if (models.length > 0) {
        // Get the most recently created model
        const latest = models.reduce((latest, current) => 
          current.createdAt > latest.createdAt ? current : latest
        );
        setLatestModel({ id: latest.id, name: latest.name });
      }
    };
    loadLatestModel();
  }, []);

  // Webcam initialization and cleanup
  useEffect(() => {
    return () => {
      if (recordingInterval.current) {
        clearInterval(recordingInterval.current);
      }
    };
  }, []);

  // Add this useEffect to initialize webcam stream
  useEffect(() => {
    const initializeWebcam = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 1280, height: 720, facingMode: "user" }
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (error) {
        console.error('Error accessing webcam:', error);
        alert('Webcam access required for recording');
      }
    };

    initializeWebcam();
  }, []);

  const startRecording = async () => {
    if (!webcamRef.current) {
      alert('Webcam not ready!');
      return;
    }

    setIsRecording(true);
    setShowTutorial(false);
    setCountdown(30);
    setRecordingTime(0);
    frames.current = [];
    
    const startTime = Date.now();
    
    // Clear any existing interval
    if (recordingInterval.current) {
      clearInterval(recordingInterval.current);
    }

    recordingInterval.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, 30000 - elapsed);
      
      setCountdown(remaining / 1000);
      setRecordingTime(elapsed);

      // Capture frame every 100ms (10fps)
      const screenshot = webcamRef.current?.getScreenshot();
      if (screenshot) {
        frames.current.push(screenshot);
      }

      if (elapsed >= 30000) {
        stopRecording();
      }
    }, 100);
  };

  const stopRecording = () => {
    if (recordingInterval.current) {
      clearInterval(recordingInterval.current);
    }
    
    // Filter to only keep every 3rd frame
    const filteredFrames = frames.current.filter((_, i) => i % EXTRACT_EVERY === 0);
    setCapturedFrames(filteredFrames);
    
    setIsRecording(false);
    setCountdown(0);
    setRecordingTime(0);
  };

  const handleFrameClick = (index: number, e: React.MouseEvent<HTMLDivElement>) => {
    const img = e.currentTarget.querySelector('img');
    if (!img) return;

    const rect = img.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;

    setLabels(prev => {
      const newLabels = [...prev];
      if (!newLabels[index]) newLabels[index] = { orange: null, white: null };
      
      // Determine which ball to label
      const currentBall = !newLabels[index]?.orange ? 'orange' : 
                         !newLabels[index]?.white ? 'white' : null;

      if (!currentBall) return newLabels;
      
      const boundingPoints = generateBoundingPoints(x, y);
      
      newLabels[index][currentBall] = {
        x,
        y,
        width: BBOX_SIZE,
        height: BBOX_SIZE,
        boundingPoints,
        isVisible: true
      };

      return newLabels;
    });
  };

  const generateBoundingPoints = (centerX: number, centerY: number) => {
    const points: Array<{ x: number; y: number }> = [];
    const radius = BBOX_SIZE/2;
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2;
      const x = centerX + Math.cos(angle) * radius;
      const y = centerY + Math.sin(angle) * radius;
      points.push({ x, y });
    }
    return points;
  };

  // Auto-label function
  const autoLabelFrame = async (frameDataUrl: string, index: number) => {
    try {
      const img = new Image();
      img.src = frameDataUrl;
      await new Promise((resolve) => { img.onload = resolve; });

      const model = await modelManager.getModel();
      const tensor = tf.tidy(() => {
        return tf.browser.fromPixels(img)
          .resizeBilinear([128, 128])
          .expandDims(0)
          .toFloat()
          .div(255.0);
      });

      const prediction = model.predict(tensor) as tf.Tensor;
      const [orangeX, orangeY, whiteX, whiteY] = await prediction.data();

      // Use the same ball dimensions as manual labeling
      const width = 0.025;
      const height = 0.025;

      setLabels(prev => {
        const newLabels = [...prev];
        newLabels[index] = {
          orange: { 
            x: orangeX, 
            y: orangeY, 
            isVisible: true,
            width,
            height,
            boundingPoints: generateBoundingPoints(orangeX, orangeY)
          },
          white: { 
            x: whiteX, 
            y: whiteY, 
            isVisible: true,
            width,
            height,
            boundingPoints: generateBoundingPoints(whiteX, whiteY)
          }
        };
        return newLabels;
      });

      tensor.dispose();
      prediction.dispose();
    } catch (error) {
      console.error('Auto-labeling error:', error);
    }
  };

  // Auto-label all frames
  const autoLabelAllFrames = async () => {
    if (!selectedModelId) return;

    setIsAutoLabeling(true);
    try {
      await modelManager.switchModel(selectedModelId);
      
      for (let i = 0; i < capturedFrames.length; i++) {
        await autoLabelFrame(capturedFrames[i], i);
        setCurrentFrameIndex(i);
      }
    } catch (error) {
      console.error('Auto-labeling failed:', error);
    } finally {
      setIsAutoLabeling(false);
    }
  };

  const removeBallLabel = (index: number, ballType: 'orange' | 'white') => {
    setLabels(prev => {
      const newLabels = [...prev];
      if (newLabels[index]) {
        newLabels[index] = {
          ...newLabels[index],
          [ballType]: null
        };
      }
      return newLabels;
    });
  };

  const saveDataset = async () => {
    try {
      onStatusChange('processing');
      setSaveSuccess('Saving dataset...');

      // Filter valid frames (every 3rd frame with both labels)
      const validFrames = capturedFrames
        .filter((_, i) => i % EXTRACT_EVERY === 0)
        .filter((_, index) => {
          const label = labels[index];
          return label?.orange?.isVisible && label?.white?.isVisible;
        });

      if (validFrames.length === 0) {
        throw new Error('No frames with both balls labeled');
      }

      const timestamp = Date.now();
      const formData = new FormData();
      let savedCount = 0;
      
      validFrames.forEach((frame, index) => {
        const label = labels[index];
        const blob = dataURLtoBlob(frame);
        const filename = `frame_${timestamp}_${index.toString().padStart(4, '0')}`;
        
        // Save image
        formData.append('images', blob, `${filename}.jpg`);

        // Save both ball labels in a single file
        // Format: "class_id x y width height" (one ball per line)
        const labelContent = [
          `0 ${label.orange!.x.toFixed(6)} ${label.orange!.y.toFixed(6)} ${label.orange!.width.toFixed(6)} ${label.orange!.height.toFixed(6)}`,
          `1 ${label.white!.x.toFixed(6)} ${label.white!.y.toFixed(6)} ${label.white!.width.toFixed(6)} ${label.white!.height.toFixed(6)}`
        ].join('\n');

        formData.append('labels', 
          new Blob([labelContent], { type: 'text/plain' }), 
          `${filename}.txt`
        );
        
        savedCount++;
      });

      if (savedCount === 0) {
        throw new Error('No valid frames to save');
      }

      const response = await fetch('/api/dataset/save', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to save dataset');
      }
      
      setSaveSuccess(`✅ Successfully saved ${savedCount} frames to dataset`);
      setCapturedFrames([]);
      setLabels([]);
      onSaveComplete();
      onStatusChange('idle');

      // Clear success message after 5 seconds
      setTimeout(() => setSaveSuccess(null), 5000);
    } catch (error) {
      console.error('Save error:', error);
      setSaveSuccess(`❌ Error: ${error instanceof Error ? error.message : String(error)}`);
      onStatusChange('idle');
    }
  };

  const dataURLtoBlob = (dataURL: string) => {
    const byteString = atob(dataURL.split(',')[1]);
    const mimeString = dataURL.split(',')[0].split(':')[1].split(';')[0];
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    
    for (let i = 0; i < byteString.length; i++) {
      ia[i] = byteString.charCodeAt(i);
    }
    
    return new Blob([ab], { type: mimeString });
  };

  return (
    <div className="space-y-6 min-h-0">
      <div className="space-y-4">
        <div className="relative group">
          <div className="flex justify-center">
            <Webcam
              audio={false}
              ref={webcamRef}
              screenshotFormat="image/jpeg"
              videoConstraints={videoConstraints}
              className="aspect-video w-full max-w-4xl rounded-xl shadow-xl bg-gray-800 overflow-hidden"
              onUserMedia={() => console.log('Webcam ready')}
              onUserMediaError={(e) => console.error('Webcam error:', e)}
            />
          </div>
          
          {isRecording && (
            <div className="absolute top-4 right-4 bg-red-500/90 px-4 py-2 rounded-full flex items-center gap-2 text-white">
              <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
              <span>Recording: {countdown.toFixed(1)}s</span>
            </div>
          )}

          {showTutorial && (
            <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-6 text-center rounded-xl">
              <h3 className="text-2xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-pink-300 to-orange-200">
                Data Capture Guide
              </h3>
              <div className="space-y-4 text-gray-200">
                <p>1. Click record and perform movements for 30 seconds</p>
                <p>2. Click each frame to label orange then white balls</p>
                <p>3. Save when all frames are labeled</p>
              </div>
              <button
                onClick={() => setShowTutorial(false)}
                className="mt-8 px-6 py-2 bg-gradient-to-r from-pink-300/90 to-orange-200/90 rounded-lg text-gray-800 font-medium hover:opacity-90 transition-opacity"
              >
                Start Recording
              </button>
            </div>
          )}
        </div>

        {capturedFrames.length > 0 && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 p-4">
              {capturedFrames
                .filter((_, index) => index % EXTRACT_EVERY === 0)
                .map((frame, index) => {
                  const label = labels[index];
                  const isFullyLabeled = label?.orange?.isVisible && label?.white?.isVisible;
                  
                  return (
                    <div 
                      key={index}
                      className="relative bg-gray-800 rounded-xl overflow-hidden transform hover:scale-[1.02] transition-transform"
                      onClick={(e) => handleFrameClick(index, e)}
                    >
                      <img src={frame} className="w-full" alt={`Frame ${index}`} />
                      
                      {/* Orange Ball Marker */}
                      {label?.orange && (
                        <div className="absolute w-4 h-4 -translate-x-1/2 -translate-y-1/2">
                          <div className="absolute inset-0 bg-pink-300/80 rounded-full border-2 border-pink-200 shadow-lg shadow-pink-300/30 animate-pulse" />
                          <svg className="absolute inset-0 w-full h-full text-pink-300/30">
                            <circle
                              cx="50%"
                              cy="50%"
                              r="45%"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeDasharray="4 4"
                            />
                          </svg>
                        </div>
                      )}

                      {/* White Ball Marker */}
                      {label?.white && (
                        <div className="absolute w-4 h-4 -translate-x-1/2 -translate-y-1/2">
                          <div className="absolute inset-0 bg-orange-200/80 rounded-full border-2 border-orange-100 shadow-lg shadow-orange-200/30 animate-pulse" />
                        </div>
                      )}

                      <div className={`absolute top-2 right-2 px-2 py-1 rounded-full text-xs ${
                        isFullyLabeled 
                          ? 'bg-green-500/20 text-green-400' 
                          : 'bg-pink-500/20 text-pink-400'
                      }`}>
                        {isFullyLabeled ? '✓ Ready' : 'Needs Labels'}
                      </div>
                    </div>
                  );
                })}
            </div>

            <div className="sticky bottom-4 p-4 bg-gray-900/90 backdrop-blur-sm rounded-xl mx-4">
              <button
                onClick={saveDataset}
                disabled={!labels.some(l => l?.orange && l?.white)}
                className={`w-full py-3 rounded-lg font-medium transition-all ${
                  labels.some(l => l?.orange && l?.white)
                    ? 'bg-gradient-to-r from-pink-300/90 to-orange-200/90 text-gray-900 hover:shadow-lg'
                    : 'bg-gray-700/50 text-gray-400 cursor-not-allowed'
                }`}
              >
                Save Dataset ({labels.filter(l => l?.orange && l?.white).length} frames)
              </button>
            </div>
          </div>
        )}
      </div>

      {saveSuccess && (
        <div className="success-toast">
          {saveSuccess}
        </div>
      )}

      {/* Recording progress bar */}
      <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/5">
        <div 
          className="h-full bg-gradient-to-r from-pink-500 to-orange-400 transition-all duration-100"
          style={{ width: `${(recordingTime / 30000) * 100}%` }}
        />
      </div>

      {/* Auto-labeling progress */}
      {isAutoLabeling && (
        <div className="fixed top-4 right-4 bg-gray-800 px-4 py-2 rounded-lg flex items-center gap-3">
          <div className="animate-spin">
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path fill="currentColor" d="M12,4V2A10,10 0 0,0 2,12H4A8,8 0 0,1 12,4Z"/>
            </svg>
          </div>
          <span className="text-sm">
            Auto-labeling {((currentFrameIndex + 1) / capturedFrames.length * 100).toFixed(0)}%
          </span>
        </div>
      )}
    </div>
  );
} 