import React, { useState, useEffect, useCallback } from 'react';
import PdfUploader from './components/PdfUploader';
import PdfViewer from './components/PdfViewer';
import AiToolsPanel from './components/AiToolsPanel';
import { LogoIcon } from './components/icons';

// Make TypeScript aware of the pdfjsLib global variable from the CDN
declare const pdfjsLib: any;

type Language = 'en' | 'es';

interface TranslationSet {
    [key: string]: string;
}

interface AllTranslations {
    en: TranslationSet;
    es: TranslationSet;
}


const App: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [pdfDocument, setPdfDocument] = useState<any | null>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [documentText, setDocumentText] = useState<string>('');
  const [isLoadingText, setIsLoadingText] = useState<boolean>(false);
  const [croppedImage, setCroppedImage] = useState<string | null>(null);
  const [isCropModeActive, setIsCropModeActive] = useState<boolean>(false);
  const [language, setLanguage] = useState<Language>('es');
  const [translations, setTranslations] = useState<AllTranslations | null>(null);

  useEffect(() => {
    const loadTranslations = async () => {
        try {
            const [enRes, esRes] = await Promise.all([
                fetch('./i18n/en.json'),
                fetch('./i18n/es.json')
            ]);
            if (!enRes.ok || !esRes.ok) {
                throw new Error('Failed to fetch translation files');
            }
            const enData = await enRes.json();
            const esData = await esRes.json();
            setTranslations({ en: enData, es: esData });
        } catch (error) {
            console.error("Failed to load translations:", error);
            // Fallback or show an error to the user
        }
    };
    loadTranslations();
  }, []);

  const t = useCallback((key: string, replacements?: Record<string, string>): string => {
    if (!translations) return key; // Return key as fallback if translations are not loaded
    let translation = translations[language][key] || translations['en'][key] || key;
    if (replacements) {
        Object.keys(replacements).forEach(placeholder => {
            translation = translation.replace(`{${placeholder}}`, replacements[placeholder]);
        });
    }
    return translation;
  }, [language, translations]);
  
  const extractText = useCallback(async (pdfDoc: any) => {
    setIsLoadingText(true);
    let fullText = '';
    for (let i = 1; i <= pdfDoc.numPages; i++) {
      const page = await pdfDoc.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map((item: any) => item.str).join(' ');
      fullText += pageText + '\n\n';
    }
    setDocumentText(fullText);
    setIsLoadingText(false);
  }, []);

  const getTextForPages = useCallback(async (pages: number[]): Promise<string> => {
    if (!pdfDocument) return '';
    setIsLoadingText(true);
    let partialText = '';
    // Ensure pages are sorted and unique
    const uniqueSortedPages = [...new Set(pages)].sort((a, b) => a - b);
    
    for (const pageNum of uniqueSortedPages) {
      if (pageNum > 0 && pageNum <= pdfDocument.numPages) {
        const page = await pdfDocument.getPage(pageNum);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map((item: any) => item.str).join(' ');
        partialText += `[Page ${pageNum}]\n${pageText}\n\n`;
      }
    }
    setIsLoadingText(false);
    return partialText;
  }, [pdfDocument]);


  useEffect(() => {
    if (!file) return;

    const loadPdf = async () => {
      try {
        const fileReader = new FileReader();
        fileReader.onload = async (e) => {
          if (e.target?.result) {
            const typedArray = new Uint8Array(e.target.result as ArrayBuffer);
            const pdf = await pdfjsLib.getDocument({ data: typedArray }).promise;
            setPdfDocument(pdf);
            setTotalPages(pdf.numPages);
            setCurrentPage(1);
            setCroppedImage(null);
            await extractText(pdf);
          }
        };
        fileReader.readAsArrayBuffer(file);
      } catch (error) {
        console.error('Error loading PDF:', error);
      }
    };

    loadPdf();
  }, [file, extractText]);

  const handleFileSelect = (selectedFile: File) => {
    setFile(selectedFile);
  };

  const handleReset = () => {
    setFile(null);
    setPdfDocument(null);
    setTotalPages(0);
    setCurrentPage(1);
    setDocumentText('');
    setCroppedImage(null);
    setIsCropModeActive(false);
  };

  const handleActivateCropMode = () => {
    setIsCropModeActive(true);
  };

  const handleImageCropped = (imageDataUrl: string) => {
    setCroppedImage(imageDataUrl);
    setIsCropModeActive(false); // Deactivate crop mode after selection
  };

  const handleClearCroppedImage = () => {
    setCroppedImage(null);
  };
  
  if (!translations) {
    return (
        <div className="min-h-screen flex items-center justify-center bg-slate-100">
            <div className="text-slate-600 font-semibold">Loading Application...</div>
        </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col antialiased">
       <header className="bg-white shadow-md p-4 flex items-center justify-between z-20">
          <div className="flex items-center gap-3">
            <LogoIcon className="h-8 w-8 text-indigo-600" />
            <h1 className="text-2xl font-bold text-slate-800">{t('appTitle')}</h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
                <button 
                  onClick={() => setLanguage('es')} 
                  className={`px-3 py-1 text-sm rounded-md ${language === 'es' ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-700'}`}
                >
                  ES
                </button>
                <button 
                  onClick={() => setLanguage('en')} 
                  className={`px-3 py-1 text-sm rounded-md ${language === 'en' ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-700'}`}
                >
                  EN
                </button>
            </div>
            {file && (
              <button
                onClick={handleReset}
                className="px-4 py-2 bg-slate-600 text-white rounded-md hover:bg-slate-700 transition-colors"
              >
                {t('loadNewPdf')}
              </button>
            )}
          </div>
        </header>
      {!file ? (
        <div className="flex-grow flex items-center justify-center p-4">
          <PdfUploader onFileSelect={handleFileSelect} t={t}/>
        </div>
      ) : (
        <main className="flex-grow flex flex-col md:flex-row overflow-hidden">
          <div className="flex-grow w-full md:w-2/3 xl:w-3/4 flex flex-col bg-slate-200 p-4 overflow-auto">
             {pdfDocument && (
               <PdfViewer
                 pdfDocument={pdfDocument}
                 currentPage={currentPage}
                 setCurrentPage={setCurrentPage}
                 totalPages={totalPages}
                 onImageCropped={handleImageCropped}
                 cropModeActive={isCropModeActive}
                 t={t}
               />
             )}
          </div>
          <aside className="w-full md:w-1/3 xl:w-1/4 bg-white border-l border-slate-200 overflow-y-auto">
            <AiToolsPanel 
              documentText={documentText} 
              isLoadingText={isLoadingText}
              croppedImage={croppedImage}
              onClearCroppedImage={handleClearCroppedImage}
              onActivateCropMode={handleActivateCropMode}
              getTextForPages={getTextForPages}
              totalPages={totalPages}
              t={t}
              language={language}
            />
          </aside>
        </main>
      )}
    </div>
  );
};

export default App;