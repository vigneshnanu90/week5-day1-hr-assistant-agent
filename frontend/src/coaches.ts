/**
 * The interview coach: a friendly HR robot drawn procedurally (see three/Robot.tsx).
 */
export type CoachId = 'robot'

export interface Coach {
  id: CoachId
  name: string
  label: string
  /** Preferred browser voices, best first (matched against voice names). */
  voicePattern: RegExp
}

export const COACHES: Record<CoachId, Coach> = {
  robot: {
    id: 'robot',
    name: 'Nova',
    label: 'HR agent',
    voicePattern: /aria|jenny|ava|emma|michelle|samantha|zira|libby|sonia|female|google us english/i,
  },
}
