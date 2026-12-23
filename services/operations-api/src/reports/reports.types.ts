export type ProjectRole = 'Project admin' | 'Triager/QA' | 'Developer' | 'Reporter';

export type ProjectWithRole = { id: string; name: string; role: ProjectRole };

export type AgeingBucket = { key: string; label: string; count: number };

export type DefectAgeingResponse = {
  projectId: string;
  totalDefects: number;
  openDefects: number;
  buckets: AgeingBucket[];
};
