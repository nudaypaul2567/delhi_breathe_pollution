import { ForecastBounds, ForecastRecord, PipelineSchema, Node } from '../types';
import * as MockBackend from './geminiService';

const API_BASE_URL = 'http://127.0.0.1:8000/api/v1';

export const fetchForecastData = async (params: {
  fromDate: string;
  toDate: string;
  granularity?: string;
  sites: number[];
}) => {
  try {
    const queryParams = new URLSearchParams();
    queryParams.append('start_date', params.fromDate);
    queryParams.append('end_date', params.toDate);
    queryParams.append('granularity', params.granularity || '1h');

    params.sites.forEach((id) => {
      queryParams.append('sites', id.toString());
    });

    const response = await fetch(`${API_BASE_URL}/forecast?${queryParams.toString()}`);

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`API Error: ${response.status} - ${text}`);
    }

    return response.json();
  } catch (error) {
    console.error('Forecast fetch failed:', error);
    throw error;
  }
};

export const fetchForecastRecords = async (): Promise<ForecastRecord[]> => {
  const response = await fetch(`${API_BASE_URL}/forecast/records`);

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`API Error: ${response.status} - ${text}`);
  }

  return response.json();
};

export const fetchForecastBounds = async (): Promise<ForecastBounds> => {
  const response = await fetch(`${API_BASE_URL}/forecast/bounds`);

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`API Error: ${response.status} - ${text}`);
  }

  return response.json();
};

export const fetchAnalysis = async (context: string) => {
  return MockBackend.generateAnalysis(context);
};

export const fetchChatResponse = async (message: string, context: string) => {
  return MockBackend.chatWithGemini(message, context);
};

export const fetchPipelinePlan = async (prompt: string, currentNodes: Node[]): Promise<PipelineSchema | null> => {
  return MockBackend.generateFeaturePipeline(prompt, currentNodes);
};

export const uploadDatasetFeatures = async (file: File) => {
  try {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${API_BASE_URL}/features/upload`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'Upload failed');
    }

    return response.json();
  } catch (error) {
    console.error('Upload failed:', error);
    throw error;
  }
};
