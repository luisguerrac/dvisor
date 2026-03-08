import React, { useState, useEffect, useRef } from 'react';
import { AiTool } from '../types';
import { generateSummary, generateKeyPoints, answerQuestion, analyzeImage } from '../services/geminiService';
import { SummaryIcon, KeyPointsIcon, QuestionIcon, ImageIcon } from './icons';
import Spinner from './Spinner';

type Language = 'en' | 'es';

interface AiToolsPanelProps {
  documentText: string;
  isLoadingText: boolean;
  croppedImage: string | null;
  onClearCroppedImage: () => void;
  onActivateCropMode: () => void;
  getTextForPages: (pages: number[]) => Promise<string>;
  totalPages: number;
  t: (key: string, replacements?: Record<string, string>) => string;
  language: Language;
}

const AiToolButton: React.FC<{
  label: string;
  tool: AiTool;
  activeTool: AiTool | null;
  onClick: (tool: AiTool) => void;
  children: React.ReactNode;
  disabled?: boolean;
}> = ({ label, tool, activeTool, onClick, children, disabled = false }) => (
  <button
    onClick={() => onClick(tool)}
    disabled={disabled}
    className={`flex-1 p-3 text-sm font-semibold flex flex-col items-center gap-1 rounded-md transition-colors ${
      activeTool === tool
        ? 'bg-indigo-100 text-indigo-700'
        : 'text-slate-600 hover:bg-slate-100'
    } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
  >
    {children}
    {label}
  </button>
);

const parsePageScope = (scope: string, maxPage: number): number[] | null => {
    if (!scope.trim()) return []; // Empty means all pages
    const pages = new Set<number>();
    const parts = scope.split(',');
    const rangeRegex = /^\s*(\d+)\s*-\s*(\d+)\s*$/;
    const singleRegex = /^\s*(\d+)\s*$/;

    for (const part of parts) {
        const rangeMatch = part.match(rangeRegex);
        const singleMatch = part.match(singleRegex);

        if (rangeMatch) {
            const start = parseInt(rangeMatch[1], 10);
            const end = parseInt(rangeMatch[2], 10);
            if (start > end || start < 1 || end > maxPage) return null;
            for (let i = start; i <= end; i++) {
                pages.add(i);
            }
        } else if (singleMatch) {
            const page = parseInt(singleMatch[1], 10);
            if (page < 1 || page > maxPage) return null;
            pages.add(page);
        } else {
            return null; // Invalid format
        }
    }
    return Array.from(pages);
};


const AiToolsPanel: React.FC<AiToolsPanelProps> = ({ documentText, isLoadingText, croppedImage, onClearCroppedImage, onActivateCropMode, getTextForPages, totalPages, t, language }) => {
  const [activeTool, setActiveTool] = useState<AiTool>(AiTool.SUMMARY);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [aiResponse, setAiResponse] = useState<string>('');
  const [question, setQuestion] = useState<string>('');
  const [pageScope, setPageScope] = useState('');
  const [pageScopeError, setPageScopeError] = useState('');
  const lastAnalyzedImage = useRef<string | null>(null);

  useEffect(() => {
    // Automatically analyze a newly cropped image
    if (croppedImage && croppedImage !== lastAnalyzedImage.current) {
      lastAnalyzedImage.current = croppedImage;
      setActiveTool(AiTool.IMAGE_ANALYSIS); // Switch to the image tab
      setQuestion('');
      
      const performAutomaticAnalysis = async () => {
        setIsLoading(true);
        setAiResponse('');
        const defaultPrompt = t('geminiImageAnalysisPrompt');
        const response = await analyzeImage(croppedImage, defaultPrompt, language);
        setAiResponse(response);
        setIsLoading(false);
      };

      performAutomaticAnalysis();
    }
  }, [croppedImage, language, t]);

  const handleToolClick = (tool: AiTool) => {
    if (tool === AiTool.IMAGE_ANALYSIS) {
      onActivateCropMode();
    } else {
       setActiveTool(tool);
    }
    setAiResponse('');
    setPageScopeError('');
  };

  const executeTextAnalysis = async (tool: AiTool, currentQuestion: string = '') => {
    const parsedPages = parsePageScope(pageScope, totalPages);
    if (parsedPages === null) {
        setPageScopeError(t('errorInvalidPageRange'));
        return;
    }
    setPageScopeError('');
    setIsLoading(true);
    setAiResponse('');

    const textToAnalyze = parsedPages.length > 0 ? await getTextForPages(parsedPages) : documentText;
    if (!textToAnalyze) {
      setIsLoading(false);
      return;
    }

    let response = '';
    if (tool === AiTool.SUMMARY) {
        response = await generateSummary(textToAnalyze, language);
    } else if (tool === AiTool.KEY_POINTS) {
        response = await generateKeyPoints(textToAnalyze, language);
    } else if (tool === AiTool.QA) {
        response = await answerQuestion(textToAnalyze, currentQuestion, language);
    }
    
    setAiResponse(response);
    setIsLoading(false);
  }
  
  const handleQuestionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    
    if (activeTool === AiTool.QA) {
      await executeTextAnalysis(AiTool.QA, question);
    } else if (activeTool === AiTool.IMAGE_ANALYSIS) {
      if (!croppedImage) return;
      setIsLoading(true);
      setAiResponse('');
      const response = await analyzeImage(croppedImage, question, language);
      setAiResponse(response);
      setIsLoading(false);
    }
  };

  const renderContent = () => {
    if (isLoadingText) {
      return (
        <div className="flex flex-col items-center justify-center text-center p-8 text-slate-500">
          <Spinner t={t} />
          <p className="mt-4">{t('analyzingPdf')}</p>
        </div>
      );
    }

    const isTextTool = activeTool === AiTool.SUMMARY || activeTool === AiTool.KEY_POINTS || activeTool === AiTool.QA;
    const isQaTool = activeTool === AiTool.QA || activeTool === AiTool.IMAGE_ANALYSIS;
    
    const placeholder = activeTool === AiTool.IMAGE_ANALYSIS 
      ? t('askImageQuestionPlaceholder')
      : t('askDocumentQuestionPlaceholder');

    return (
      <div className="flex-grow flex flex-col">
        {isTextTool && (
           <div className="p-4 border-b border-slate-200">
             <label htmlFor="page-scope" className="block text-sm font-medium text-slate-700 mb-1">{t('analyzePagesLabel')}</label>
             <input
                type="text"
                id="page-scope"
                value={pageScope}
                onChange={(e) => {
                  setPageScope(e.target.value);
                  if (pageScopeError) setPageScopeError('');
                }}
                placeholder={t('analyzePagesPlaceholder')}
                className={`w-full p-2 border rounded-md focus:ring-2 ${pageScopeError ? 'border-red-500 ring-red-300' : 'border-slate-300 focus:ring-indigo-500 focus:border-indigo-500'}`}
              />
              {pageScopeError && <p className="text-xs text-red-600 mt-1">{pageScopeError}</p>}
           </div>
        )}
        
        {isQaTool && (
          <form onSubmit={handleQuestionSubmit} className="p-4 border-b border-slate-200">
            <div className="relative">
                <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder={placeholder}
                    className="w-full p-2 pr-24 border border-slate-300 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
                <button 
                    type="submit"
                    disabled={isLoading || !question.trim()}
                    className="absolute right-1 top-1/2 -translate-y-1/2 px-4 py-1.5 bg-indigo-600 text-white text-sm font-semibold rounded-md hover:bg-indigo-700 disabled:bg-indigo-300 transition-colors"
                >
                    {isLoading ? <Spinner t={t}/> : t('askButton')}
                </button>
            </div>
          </form>
        )}

        <div className="flex-grow p-4 overflow-y-auto">
           {activeTool === AiTool.IMAGE_ANALYSIS && croppedImage && (
            <div className="mb-4">
                <div className="flex justify-between items-center mb-2">
                    <h3 className="text-sm font-bold text-slate-600">{t('selectedImage')}</h3>
                    <button onClick={onClearCroppedImage} className="text-xs text-slate-500 hover:text-slate-800">{t('remove')}</button>
                </div>
                <img src={croppedImage} alt="Cropped selection" className="rounded-md border border-slate-300 w-full" />
            </div>
           )}

          {isLoading ? (
            <div className="flex flex-col items-center justify-center text-center p-8 text-slate-500">
              <Spinner t={t}/>
              <p className="mt-4">{t('aiThinking')}</p>
            </div>
          ) : aiResponse ? (
            <div className="max-w-none">
                <pre className="whitespace-pre-wrap font-sans text-base text-slate-800 bg-transparent p-0">{aiResponse}</pre>
            </div>
          ) : (
             <div className="text-center text-slate-400 mt-16 px-4">
                {activeTool === AiTool.SUMMARY && <p>{t('summaryPrompt')}</p>}
                {activeTool === AiTool.KEY_POINTS && <p>{t('keyPointsPrompt')}</p>}
                {activeTool === AiTool.QA && <p>{t('qaPrompt')}</p>}
                {activeTool === AiTool.IMAGE_ANALYSIS && <p>{t('imageAnalysisPrompt')}</p>}
            </div>
          )}
        </div>

        {(activeTool === AiTool.SUMMARY || activeTool === AiTool.KEY_POINTS) && (
            <div className="p-4 border-t border-slate-200">
                <button 
                    onClick={() => executeTextAnalysis(activeTool)}
                    disabled={isLoading}
                    className="w-full px-4 py-2.5 bg-indigo-600 text-white font-semibold rounded-md hover:bg-indigo-700 disabled:bg-indigo-300 transition-colors"
                >
                   {isLoading ? t('generatingButton') : t('generateButton')}
                </button>
            </div>
        )}
      </div>
    );
  };
  
  return (
    <div className="h-full flex flex-col">
      <div className="p-4 border-b border-slate-200">
        <h2 className="text-lg font-bold text-slate-800 mb-3">{t('aiAssistant')}</h2>
        <div className="flex items-center justify-around gap-2 bg-slate-50 p-1 rounded-lg">
          <AiToolButton label={t('summary')} tool={AiTool.SUMMARY} activeTool={activeTool} onClick={handleToolClick}>
             <SummaryIcon className="h-5 w-5" />
          </AiToolButton>
          <AiToolButton label={t('keyPoints')} tool={AiTool.KEY_POINTS} activeTool={activeTool} onClick={handleToolClick}>
             <KeyPointsIcon className="h-5 w-5" />
          </AiToolButton>
          <AiToolButton label={t('questions')} tool={AiTool.QA} activeTool={activeTool} onClick={handleToolClick}>
             <QuestionIcon className="h-5 w-5" />
          </AiToolButton>
          <AiToolButton label={t('analyzeImage')} tool={AiTool.IMAGE_ANALYSIS} activeTool={activeTool} onClick={handleToolClick}>
             <ImageIcon className="h-5 w-5" />
          </AiToolButton>
        </div>
      </div>
      {renderContent()}
    </div>
  );
};

export default AiToolsPanel;