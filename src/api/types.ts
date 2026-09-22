export interface User {
  id: string
  email: string
}

export interface TokenPairResponse {
  user?: User
  access_token: string
  refresh_token: string
}

export interface Task {
  id: string
  title: string
  description: string
  done: boolean
  created_at: string
  completed_at: string | null
}

export interface TaskPage {
  tasks: Task[]
  total: number
}

export interface TaskUpdate {
  title?: string
  description?: string
  done?: boolean
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}
