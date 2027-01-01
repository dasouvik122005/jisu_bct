import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export type TaskSort = 'manual' | 'createdAt' | 'dueDate' | 'priority';
export type TaskStatusFilter = 'all' | 'pending' | 'completed';
export type TaskStatus = 'pending' | 'in-progress' | 'completed';
export type TaskPriority = 'low' | 'medium' | 'high';

export interface Task {
  _id: string;
  title: string;
  description: string;
  subtasks: { title: string; completed: boolean }[];
  order: number;
  status: TaskStatus;
  priority: TaskPriority;
  category: string;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export type TaskUpdate = Partial<Pick<
  Task,
  'title' | 'description' | 'subtasks' | 'status' | 'priority' | 'category' | 'dueDate'
>>;

export interface TaskPage {
  tasks: Task[];
  total: number;
  totalCompleted: number;
  filteredTotal: number;
  page: number;
  pages: number;
}

@Injectable({
  providedIn: 'root'
})
export class TaskService {
  private apiUrl = `${environment.apiUrl}/tasks`;

  constructor(private http: HttpClient) {}

  getTasks(
    page: number,
    limit: number,
    status: TaskStatusFilter,
    sort: TaskSort,
    search: string
  ): Observable<TaskPage> {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      status,
      sort,
      search,
    });
    return this.http.get<TaskPage>(`${this.apiUrl}?${params}`);
  }

  createTask(task: Pick<Task, 'title' | 'description' | 'priority' | 'category' | 'dueDate'>): Observable<Task> {
    return this.http.post<Task>(this.apiUrl, task);
  }

  updateTask(id: string, task: TaskUpdate): Observable<Task> {
    return this.http.put<Task>(`${this.apiUrl}/${id}`, task);
  }

  deleteTask(id: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }

  reorderTasks(
    status: 'pending' | 'completed',
    tasks: { id: string; order: number }[]
  ): Observable<any> {
    return this.http.put(`${this.apiUrl}/reorder`, { status, tasks });
  }
}
