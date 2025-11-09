import React from 'react';
import { CloseIcon } from './icons/CloseIcon';

interface ImageZoomModalProps {
  isOpen: boolean;
  imageUrl: string | null;
  onClose: () => void;
}

export const ImageZoomModal = ({ isOpen, imageUrl, onClose }: ImageZoomModalProps) => {
  if (!isOpen || !imageUrl) {
    return null;
  }

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Image Zoom View"
    >
      <div 
        className="relative p-4"
        onClick={(e) => e.stopPropagation()} // Prevent closing modal when clicking on the image container
      >
        <img
          src={imageUrl}
          alt="Zoomed edited"
          className="max-w-[90vw] max-h-[90vh] object-contain rounded-lg shadow-2xl"
        />
      </div>
      <button
        onClick={onClose}
        className="absolute top-4 right-4 text-white bg-black/50 rounded-full p-2 hover:bg-black/75 transition-colors"
        aria-label="Close zoom view"
      >
        <CloseIcon className="w-6 h-6" />
      </button>
    </div>
  );
};
