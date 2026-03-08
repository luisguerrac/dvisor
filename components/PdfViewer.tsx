import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';

interface PdfViewerProps {
  pdfDocument: any;
  currentPage: number;
  setCurrentPage: (page: number) => void;
  totalPages: number;
  onImageCropped: (imageDataUrl: string) => void;
  cropModeActive: boolean;
  t: (key: string, replacements?: Record<string, string>) => string;
}

const PdfViewer: React.FC<PdfViewerProps> = ({ pdfDocument, currentPage, setCurrentPage, totalPages, onImageCropped, cropModeActive, t }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isSelecting, setIsSelecting] = useState(false);
  const [selection, setSelection] = useState<{ startX: number; startY: number; endX: number; endY: number } | null>(null);

  const renderPage = useCallback(async () => {
    if (!pdfDocument) return;

    const page = await pdfDocument.getPage(currentPage);
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    
    const context = canvas.getContext('2d');
    if (!context) return;

    const dpr = window.devicePixelRatio || 1;
    const viewport = page.getViewport({ scale: 1 });
    const scale = container.clientWidth / viewport.width;
    const scaledViewport = page.getViewport({ scale: scale * dpr });
    
    canvas.height = scaledViewport.height;
    canvas.width = scaledViewport.width;
    canvas.style.width = `${scaledViewport.width / dpr}px`;
    canvas.style.height = `${scaledViewport.height / dpr}px`;

    const renderContext = {
      canvasContext: context,
      viewport: scaledViewport,
    };
    
    await page.render(renderContext).promise;
  }, [pdfDocument, currentPage]);

  // Render when page or document changes
  useEffect(() => {
    renderPage();
  }, [renderPage]);

  // Add resize listener to re-render on window size changes
  useEffect(() => {
    let debounceTimeout: number;
    const handleResize = () => {
      clearTimeout(debounceTimeout);
      debounceTimeout = window.setTimeout(() => renderPage(), 100);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      clearTimeout(debounceTimeout);
    };
  }, [renderPage]);


  const goToPreviousPage = () => {
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1);
    }
  };

  const goToNextPage = () => {
    if (currentPage < totalPages) {
      setCurrentPage(currentPage + 1);
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cropModeActive || !canvasRef.current) return;
    const canvasRect = canvasRef.current.getBoundingClientRect();
    const startX = e.clientX - canvasRect.left;
    const startY = e.clientY - canvasRect.top;
    setIsSelecting(true);
    setSelection({ startX, startY, endX: startX, endY: startY });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isSelecting || !selection || !canvasRef.current) return;
    const canvasRect = canvasRef.current.getBoundingClientRect();
    setSelection({
      ...selection,
      endX: e.clientX - canvasRect.left,
      endY: e.clientY - canvasRect.top,
    });
  };

  const handleMouseUp = () => {
    if (!isSelecting || !selection || !canvasRef.current) return;
    
    const canvas = canvasRef.current;
    const dpr = window.devicePixelRatio || 1;

    const rect = {
      x: Math.min(selection.startX, selection.endX),
      y: Math.min(selection.startY, selection.endY),
      width: Math.abs(selection.startX - selection.endX),
      height: Math.abs(selection.startY - selection.endY),
    };

    // Ignore tiny selections
    if (rect.width > 5 && rect.height > 5) {
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = rect.width * dpr;
      tempCanvas.height = rect.height * dpr;
      const tempCtx = tempCanvas.getContext('2d');
      if (tempCtx) {
        tempCtx.drawImage(
          canvas,
          rect.x * dpr, rect.y * dpr, rect.width * dpr, rect.height * dpr,
          0, 0, rect.width * dpr, rect.height * dpr
        );
        onImageCropped(tempCanvas.toDataURL('image/png'));
      }
    }
    
    setIsSelecting(false);
    setSelection(null);
  };

  const selectionStyle = selection ? {
    left: Math.min(selection.startX, selection.endX),
    top: Math.min(selection.startY, selection.endY),
    width: Math.abs(selection.startX - selection.endX),
    height: Math.abs(selection.startY - selection.endY),
  } : {};

  return (
    <div className="flex flex-col h-full w-full items-center">
      <div className="w-full mb-4 flex justify-center items-center gap-4 sticky top-0 bg-slate-200 py-2 z-10">
        <button
          onClick={goToPreviousPage}
          disabled={currentPage <= 1}
          className="p-2 rounded-full bg-white shadow-md hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          aria-label={t('viewerPreviousPage')}
        >
          <ChevronLeftIcon className="h-6 w-6 text-slate-700" />
        </button>
        <span className="text-lg font-medium text-slate-700">
          {t('viewerPage')} {currentPage} {t('viewerOf')} {totalPages}
        </span>
        <button
          onClick={goToNextPage}
          disabled={currentPage >= totalPages}
          className="p-2 rounded-full bg-white shadow-md hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          aria-label={t('viewerNextPage')}
        >
          <ChevronRightIcon className="h-6 w-6 text-slate-700" />
        </button>
      </div>
      <div ref={containerRef} className="relative flex-grow w-full flex justify-center overflow-auto">
        <canvas ref={canvasRef} className="shadow-lg" />
         {(cropModeActive || isSelecting) && (
          <div
            className={`absolute top-0 left-0 w-full h-full ${cropModeActive ? 'cursor-crosshair' : ''}`}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp} // End selection if mouse leaves area
          >
            {isSelecting && selection && (
              <div
                className="absolute border-2 border-dashed border-indigo-600 bg-indigo-500 bg-opacity-25 pointer-events-none"
                style={selectionStyle}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default PdfViewer;