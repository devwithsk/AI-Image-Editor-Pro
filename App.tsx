
import React, { useState, useCallback, useRef, ChangeEvent, DragEvent, useEffect } from 'react';
import { editImageWithPrompt } from './services/geminiService';
import { fileToBase64 } from './utils/fileUtils';
import { MagicWandIcon } from './components/icons/MagicWandIcon';
import { UploadIcon } from './components/icons/UploadIcon';
import { Spinner } from './components/Spinner';
import { DownloadIcon } from './components/icons/DownloadIcon';
import { ClearIcon } from './components/icons/ClearIcon';
import { UndoIcon } from './components/icons/UndoIcon';
import { RedoIcon } from './components/icons/RedoIcon';
import { ImageZoomModal } from './components/ImageZoomModal';
import { MicrophoneIcon } from './components/icons/MicrophoneIcon';

// Add type declarations for browser-specific SpeechRecognition API
declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

interface OriginalImage {
  file: File;
  url: string; // Blob URL for preview
  base64: string; // Base64 for API calls
}

const initialPromptSuggestions = [
  'Add a retro, cinematic filter',
  'Make the sky a vibrant galaxy',
  'Turn the season to autumn',
  'Add a friendly robot to the scene',
  'Apply a pop-art style',
  'Remove the person in the background',
];

export default function App() {
  const [originalImage, setOriginalImage] = useState<OriginalImage | null>(null);
  const [history, setHistory] = useState<string[]>([]); // Array of base64 strings
  const [historyIndex, setHistoryIndex] = useState<number>(-1); // -1 means original, 0+ is index in history
  const [prompt, setPrompt] = useState<string>('');
  const [promptSuggestions, setPromptSuggestions] = useState<string[]>(initialPromptSuggestions);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isZoomModalOpen, setIsZoomModalOpen] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null); // To hold the SpeechRecognition instance

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.warn("Speech recognition is not supported by this browser.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.lang = 'en-US';
    recognition.interimResults = false;

    recognition.onstart = () => {
      setIsListening(true);
      setError(null);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognition.onerror = (event: any) => {
      let errorMessage = `Speech recognition error: ${event.error}`;
      if (event.error === 'no-speech') {
        errorMessage = "No speech was detected. Please try again.";
      } else if (event.error === 'audio-capture') {
        errorMessage = "Microphone not found. Please ensure it's connected and enabled.";
      } else if (event.error === 'not-allowed') {
        errorMessage = "Microphone access was denied. Please allow microphone access in your browser settings.";
      }
      setError(errorMessage);
      setIsListening(false);
    };

    recognition.onresult = (event: any) => {
      const transcript = event.results[event.results.length - 1][0].transcript.trim();
      setPrompt(prev => (prev ? `${prev} ${transcript}` : transcript));
    };

    recognitionRef.current = recognition;

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, []);

  const handleMicClick = () => {
    if (!recognitionRef.current) return;

    if (isListening) {
      recognitionRef.current.stop();
    } else {
      try {
        recognitionRef.current.start();
      } catch (e) {
        setError("Could not start speech recognition. Please check your microphone.");
        setIsListening(false);
      }
    }
  };

  const handleImageUpload = async (file: File) => {
    if (file && file.type.startsWith('image/')) {
      setIsLoading(true);
      setError(null);
      try {
        const imageUrl = URL.createObjectURL(file);
        const base64 = await fileToBase64(file);
        setOriginalImage({ file, url: imageUrl, base64 });
        setHistory([]);
        setHistoryIndex(-1);
      } catch (err) {
        setError("Failed to process image file.");
      } finally {
        setIsLoading(false);
      }
    } else {
      setError('Please select a valid image file.');
    }
  };

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleImageUpload(e.target.files[0]);
    }
  };
  
  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleImageUpload(e.dataTransfer.files[0]);
    }
  }, []);


  const handleGenerate = async () => {
    if (!originalImage || !prompt.trim()) {
      setError('Please upload an image and enter a prompt.');
      return;
    }

    const currentPrompt = prompt.trim();
    
    // Add prompt to suggestions and clear input field
    setPromptSuggestions(prev => 
      [currentPrompt, ...prev.filter(p => p !== currentPrompt)].slice(0, 6)
    );
    setPrompt('');

    setIsLoading(true);
    setError(null);

    try {
      const baseImageForEdit = historyIndex === -1 ? originalImage.base64 : history[historyIndex];
      const mimeType = originalImage.file.type;
      
      const newImageBase64 = await editImageWithPrompt(
        baseImageForEdit,
        mimeType,
        currentPrompt
      );

      const newHistory = history.slice(0, historyIndex + 1);
      newHistory.push(newImageBase64);
      setHistory(newHistory);
      setHistoryIndex(newHistory.length - 1);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleUndo = () => {
    if (historyIndex > -1) {
      setHistoryIndex(prevIndex => prevIndex - 1);
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      setHistoryIndex(prevIndex => prevIndex + 1);
    }
  };
  
  const handleDownload = () => {
    const currentImageBase64 = history[historyIndex];
    if (!currentImageBase64) return;

    const link = document.createElement('a');
    link.href = `data:image/png;base64,${currentImageBase64}`;
    link.download = `edited-${originalImage?.file.name || 'image'}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleReset = () => {
    if (originalImage) {
        URL.revokeObjectURL(originalImage.url);
    }
    setOriginalImage(null);
    setHistory([]);
    setHistoryIndex(-1);
    setPrompt('');
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsZoomModalOpen(false);
      }
    };

    if (isZoomModalOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isZoomModalOpen]);


  const currentGeneratedImage = historyIndex > -1 ? `data:image/png;base64,${history[historyIndex]}` : null;
  const canUndo = historyIndex > -1;
  const canRedo = historyIndex < history.length - 1;

  return (
    <div className="min-h-screen bg-gray-900 text-gray-200 font-sans p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto">
        <header className="text-center mb-8">
          <h1 className="text-4xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-600">
            AI Image Editor Pro
          </h1>
          <p className="mt-2 text-lg text-gray-400">
            Transform your images with the power of AI-driven text prompts.
          </p>
        </header>
        
        {error && (
          <div className="bg-red-900/50 border border-red-700 text-red-300 px-4 py-3 rounded-lg relative mb-6" role="alert">
            <strong className="font-bold">Error: </strong>
            <span className="block sm:inline">{error}</span>
          </div>
        )}

        <main className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left Panel: Controls & Original Image */}
          <div className="flex flex-col gap-6">
            <div 
              className={`relative border-2 border-dashed rounded-xl p-6 text-center transition-colors duration-300 ${isDragging ? 'border-purple-500 bg-gray-800/50' : 'border-gray-600 hover:border-purple-500'}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !originalImage && !isLoading && fileInputRef.current?.click()}
            >
              <input
                type="file"
                ref={fileInputRef}
                onChange={onFileChange}
                accept="image/*"
                className="hidden"
                disabled={isLoading}
              />
              {isLoading && !originalImage ? (
                <div className="flex flex-col items-center justify-center h-64 text-gray-500">
                  <Spinner className="w-12 h-12" />
                </div>
              ) : originalImage ? (
                <div>
                  <h3 className="text-xl font-semibold mb-4 text-gray-300">Original Image</h3>
                  <img src={originalImage.url} alt="Original" className="max-h-80 w-auto mx-auto rounded-lg shadow-lg" />
                  <div className="flex items-center justify-center gap-4 mt-4">
                    <button onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }} className="text-sm font-medium text-purple-400 hover:text-purple-300 transition-colors disabled:opacity-50" disabled={isLoading}>
                      Change Image
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); handleReset(); }} className="text-sm font-medium text-red-400 hover:text-red-300 transition-colors flex items-center gap-1.5 disabled:opacity-50" disabled={isLoading}>
                      <ClearIcon className="w-4 h-4" /> Reset
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-64 text-gray-500 cursor-pointer">
                  <UploadIcon className="w-12 h-12 mb-4" />
                  <p className="font-semibold">Click to upload or drag & drop</p>
                  <p className="text-sm">PNG, JPG, WEBP, etc.</p>
                </div>
              )}
            </div>

            <div className="bg-gray-800/50 p-6 rounded-xl border border-gray-700">
              <label htmlFor="prompt" className="block text-xl font-semibold mb-3 text-gray-300">
                Editing Prompt
              </label>
              <div className="relative">
                <textarea
                  id="prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g., 'Add a retro cinematic filter' or click the mic to speak..."
                  className="w-full h-24 p-3 pr-12 bg-gray-900/70 border border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-colors"
                  disabled={!originalImage || isLoading}
                />
                <button
                  type="button"
                  onClick={handleMicClick}
                  disabled={!originalImage || isLoading}
                  className={`absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed ${
                    isListening
                      ? 'bg-red-600 text-white animate-pulse'
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                  }`}
                  aria-label={isListening ? 'Stop listening' : 'Start listening'}
                  title={isListening ? 'Stop listening' : 'Start listening'}
                >
                  <MicrophoneIcon className="w-5 h-5" />
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {promptSuggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => setPrompt(suggestion)}
                    disabled={!originalImage || isLoading}
                    className="px-3 py-1 bg-gray-700 text-gray-300 rounded-full text-sm hover:bg-gray-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
              <button
                onClick={handleGenerate}
                disabled={!originalImage || !prompt || isLoading}
                className="mt-4 w-full flex items-center justify-center gap-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white font-bold py-3 px-4 rounded-lg hover:from-purple-700 hover:to-pink-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 transform hover:scale-105"
              >
                {isLoading ? (
                  <>
                    <Spinner className="w-5 h-5" />
                    Generating...
                  </>
                ) : (
                  <>
                    <MagicWandIcon className="w-5 h-5" />
                    Generate
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right Panel: Generated Image */}
          <div className="bg-gray-800/50 p-6 rounded-xl border border-gray-700 flex flex-col items-center justify-center min-h-[400px]">
            <h2 className="text-2xl font-semibold mb-4 text-gray-300">Edited Image</h2>
            <div className="relative w-full h-full flex items-center justify-center rounded-lg bg-gray-900/50 aspect-square">
              {isLoading && !currentGeneratedImage ? (
                <div className="flex flex-col items-center text-gray-400">
                  <Spinner className="w-10 h-10 mb-4" />
                  <p className="text-lg">AI is working its magic...</p>
                </div>
              ) : currentGeneratedImage ? (
                <>
                  <img 
                    src={currentGeneratedImage} 
                    alt="Generated" 
                    className={`max-h-full max-w-full object-contain rounded-md shadow-2xl transition-opacity duration-300 cursor-zoom-in ${isLoading ? 'opacity-50' : 'opacity-100'}`}
                    onClick={() => setIsZoomModalOpen(true)}
                  />
                  <div className="absolute top-3 right-3 flex gap-2">
                    <button
                      onClick={handleUndo}
                      disabled={!canUndo || isLoading}
                      className="bg-gray-900/50 p-2 rounded-full hover:bg-black/50 transition-colors focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-800 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed"
                      aria-label="Undo edit"
                      title="Undo"
                    >
                      <UndoIcon className="w-6 h-6 text-gray-200" />
                    </button>
                    <button
                      onClick={handleRedo}
                      disabled={!canRedo || isLoading}
                      className="bg-gray-900/50 p-2 rounded-full hover:bg-black/50 transition-colors focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-800 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed"
                      aria-label="Redo edit"
                      title="Redo"
                    >
                      <RedoIcon className="w-6 h-6 text-gray-200" />
                    </button>
                    <button
                      onClick={handleDownload}
                      disabled={isLoading}
                      className="bg-gray-900/50 p-2 rounded-full hover:bg-black/50 transition-colors focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-800 focus:ring-purple-500"
                      aria-label="Download image"
                      title="Download"
                    >
                      <DownloadIcon className="w-6 h-6 text-gray-200" />
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-gray-500 text-center px-4">Your AI-edited image will appear here.</p>
              )}
               {isLoading && currentGeneratedImage && (
                <div className="absolute inset-0 flex items-center justify-center rounded-lg pointer-events-none">
                  <Spinner className="w-10 h-10" />
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
      <ImageZoomModal
        isOpen={isZoomModalOpen}
        imageUrl={currentGeneratedImage}
        onClose={() => setIsZoomModalOpen(false)}
      />
    </div>
  );
}
