export interface Survey {
  id: string;
  title: string;
  description?: string;
  institution?: string;
  studyType?: string;
  status: 'active' | 'inactive' | 'completed';
  tags?: string[];
  compensation?: string;
  surveyUrl?: string;
  createdAt?: Date;
  updatedAt?: Date;
  expiresAt?: Date;
} 