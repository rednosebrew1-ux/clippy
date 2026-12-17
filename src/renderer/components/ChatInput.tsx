import { useState, useEffect, useRef, useCallback } from "react";
import { useChat } from "../contexts/ChatContext";
import {
  MAX_IMAGES_PER_MESSAGE,
  fileToDataUrl,
  isImageFile,
} from "../helpers/images";

export type ChatInputProps = {
  onSend: (message: string, images: string[]) => void;
  onAbort: () => void;
};

export function ChatInput({ onSend, onAbort }: ChatInputProps) {
  const { status } = useChat();
  const [message, setMessage] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [imageError, setImageError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const { isModelLoaded } = useChat();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addImageFiles = useCallback(async (files: File[]) => {
    const imageFiles = files.filter(isImageFile);

    if (imageFiles.length === 0) {
      return;
    }

    setImageError("");

    try {
      const dataUrls = await Promise.all(imageFiles.map(fileToDataUrl));

      setImages((prev) => {
        if (prev.length + dataUrls.length > MAX_IMAGES_PER_MESSAGE) {
          setImageError(
            `You can attach up to ${MAX_IMAGES_PER_MESSAGE} images.`,
          );
        }

        return [...prev, ...dataUrls].slice(0, MAX_IMAGES_PER_MESSAGE);
      });
    } catch (error) {
      console.error(error);
      setImageError("Couldn't read that image.");
    }
  }, []);

  const send = useCallback(() => {
    const trimmedMessage = message.trim();

    if (trimmedMessage || images.length > 0) {
      onSend(trimmedMessage, images);
      setMessage("");
      setImages([]);
      setImageError("");
    }
  }, [message, images, onSend]);

  const handleAbort = useCallback(() => {
    setMessage("");
    setImages([]);
    onAbort();
  }, [onAbort]);

  const handleSendOrAbort = useCallback(() => {
    if (status === "responding") {
      handleAbort();
    } else {
      send();
    }
  }, [status, handleAbort, send]);

  const buttonStyle: React.CSSProperties = {
    alignSelf: "flex-end",
    height: "23px",
  };

  useEffect(() => {
    if (isModelLoaded && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [isModelLoaded]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      send();
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData.files);

    if (files.some(isImageFile)) {
      e.preventDefault();
      void addImageFiles(files);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    void addImageFiles(Array.from(e.dataTransfer.files));
  };

  const placeholder = isModelLoaded
    ? "Type a message, press Enter to send..."
    : "This is your chat input, we're just waiting for a model to load...";

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setIsDragging(true);
        }
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      style={{
        outline: isDragging ? "2px dashed #000080" : undefined,
        outlineOffset: 2,
      }}
    >
      {images.length > 0 && (
        <div className="image-previews">
          {images.map((src, index) => (
            <div key={index} className="image-preview">
              <img src={src} alt={`Attachment ${index + 1}`} />
              <button
                type="button"
                aria-label="Remove image"
                title="Remove image"
                onClick={() =>
                  setImages((prev) => prev.filter((_, i) => i !== index))
                }
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
      {imageError && <div className="image-error">{imageError}</div>}
      <div style={{ display: "flex", alignItems: "flex-end" }}>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            void addImageFiles(Array.from(e.target.files || []));
            e.target.value = "";
          }}
        />
        <button
          type="button"
          title="Attach an image"
          aria-label="Attach an image"
          disabled={!isModelLoaded || images.length >= MAX_IMAGES_PER_MESSAGE}
          style={{
            ...buttonStyle,
            minWidth: 0,
            padding: "0 8px",
            marginRight: 4,
          }}
          onClick={() => fileInputRef.current?.click()}
        >
          📎
        </button>
        <textarea
          rows={1}
          ref={textareaRef}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          disabled={!isModelLoaded}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={placeholder}
          style={{
            flex: 1,
            marginRight: "8px",
            resize: "vertical",
            minHeight: "23px",
            width: 80,
          }}
        />
        <button
          disabled={!isModelLoaded}
          style={buttonStyle}
          onClick={handleSendOrAbort}
        >
          {status === "responding" ? "Abort" : "Send"}
        </button>
      </div>
    </div>
  );
}
