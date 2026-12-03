export type Category = 'technical' | 'behavioural' | 'hr'
export type Difficulty = 'easy' | 'medium' | 'hard'

export interface RoleProfile {
  title: string
  summary: string
  responsibilities: string[]
  must_have_skills: string[]
  nice_to_have_skills: string[]
  tools: string[]
  experience_level: string
  career_path: string[]
  related_roles: string[]
  spoken_intro: string
}

export interface InterviewQA {
  category: Category
  difficulty: Difficulty
  question: string
  model_answer: string
  what_they_look_for: string
}

export interface InterviewPrep {
  role_title: string
  questions: InterviewQA[]
  prep_checklist: string[]
  spoken_intro: string
}

export interface Source {
  id: string
  label: string
  kind: 'onet' | 'interview_bank'
  score: number | null
}

export interface TurnResult {
  reply: string
  role_title: string
  intent: string | null
  sources?: Source[]
  reference_title?: string | null
  role_profile?: RoleProfile
  interview_prep?: InterviewPrep
}

export interface ChatTurn {
  id: string
  role: 'user' | 'assistant'
  text: string
  roleTitle?: string
  roleProfile?: RoleProfile
  interviewPrep?: InterviewPrep
  sources?: Source[]
  referenceTitle?: string | null
  errors?: string[]
  pending?: boolean
  stage?: string
  expecting?: { role: boolean; prep: boolean }
}

export interface RoleHit {
  code: string
  title: string
  matched_title: string | null
  score: number
  has_interview_bank: boolean
}

export interface SavedPrepSummary {
  id: string
  role_title: string
  created_at: string
  questions: number
}

export interface SavedPrep {
  id: string
  role_title: string
  role_profile: RoleProfile | null
  interview_prep: InterviewPrep | null
  notes: string
  created_at: string
}

export interface Meta {
  model: string
  roles: number
  data_source: string
  vector_search: boolean
  api_key_configured: boolean
}
