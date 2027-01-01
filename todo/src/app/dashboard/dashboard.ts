import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Task, TaskPriority, TaskService, TaskSort, TaskStatusFilter } from '../services/task';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, DragDropModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css'
})
export class Dashboard implements OnInit, OnDestroy {
  tasks: Task[] = [];
  newTaskTitle = '';
  newTaskDescription = '';
  newTaskPriority: TaskPriority = 'medium';
  newTaskCategory = 'General';
  newTaskDueDate = '';
  searchQuery = '';
  sortBy: TaskSort = 'manual';

  isLoading = true;
  error = '';
  
  currentFilter: TaskStatusFilter = 'all';

  // Pagination & Analytics State
  currentPage = 1;
  limit = 10;
  totalPages = 1;
  totalTasks = 0;
  totalCompleted = 0;
  filteredTotal = 0;
  isLoadingMore = false;
  private requestVersion = 0;
  private searchTimer?: ReturnType<typeof setTimeout>;

  constructor(private taskService: TaskService) {}

  setFilter(filter: TaskStatusFilter) {
    this.currentFilter = filter;
    this.loadTasks();
  }

  setSort(sort: TaskSort) {
    this.sortBy = sort;
    this.loadTasks();
  }

  onSearchChange() {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
    this.searchTimer = setTimeout(() => this.loadTasks(), 250);
  }

  ngOnInit() {
    this.loadTasks();
  }

  ngOnDestroy() {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
    this.requestVersion++;
  }

  loadTasks(isLoadMore = false) {
    if (!isLoadMore) {
      this.isLoading = true;
      this.isLoadingMore = false;
      this.currentPage = 1;
    } else {
      this.isLoadingMore = true;
      this.currentPage++;
    }
    this.error = '';

    const requestVersion = ++this.requestVersion;
    this.taskService.getTasks(
      this.currentPage,
      this.limit,
      this.currentFilter,
      this.sortBy,
      this.searchQuery.trim()
    ).subscribe({
      next: (data) => {
        if (requestVersion !== this.requestVersion) return;
        if (isLoadMore) {
          this.tasks = [...this.tasks, ...data.tasks];
        } else {
          this.tasks = data.tasks;
        }
        this.totalTasks = data.total;
        this.totalCompleted = data.totalCompleted;
        this.filteredTotal = data.filteredTotal;
        this.totalPages = data.pages;
        
        this.isLoading = false;
        this.isLoadingMore = false;
      },
      error: (err) => {
        if (requestVersion !== this.requestVersion) return;
        if (isLoadMore) {
          this.currentPage--;
        }
        this.error = 'Failed to load tasks.';
        this.isLoading = false;
        this.isLoadingMore = false;
        console.error(err);
      }
    });
  }

  loadMore() {
    if (!this.isLoadingMore && this.currentPage < this.totalPages) {
      this.loadTasks(true);
    }
  }

  get analytics() {
    const total = this.totalTasks;
    const completed = this.totalCompleted;
    const pending = total - completed;
    const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);

    return { total, completed, pending, percentage };
  }

  addTask(event: Event) {
    event.preventDefault();
    if (!this.newTaskTitle.trim()) return;

    const task = {
      title: this.newTaskTitle,
      description: this.newTaskDescription,
      priority: this.newTaskPriority,
      category: this.newTaskCategory,
      dueDate: this.newTaskDueDate || null
    };

    this.taskService.createTask(task).subscribe({
      next: () => {
        this.newTaskTitle = '';
        this.newTaskDescription = '';
        this.newTaskPriority = 'medium';
        this.newTaskCategory = 'General';
        this.newTaskDueDate = '';
        this.loadTasks();
      },
      error: (err) => {
        this.error = 'Failed to add task.';
        console.error(err);
      }
    });
  }

  toggleTaskStatus(task: Task) {
    const previousStatus = task.status;
    const updatedStatus = task.status === 'completed' ? 'pending' : 'completed';
    
    // Optimistic update
    task.status = updatedStatus;
    
    // Update local analytics optimism
    if (updatedStatus === 'completed') {
      this.totalCompleted++;
    } else {
      this.totalCompleted--;
    }

    this.taskService.updateTask(task._id, { status: updatedStatus }).subscribe({
      next: () => this.loadTasks(),
      error: (err) => {
        // Revert on error
        task.status = previousStatus;
        if (previousStatus === 'completed') {
          this.totalCompleted++;
        } else {
          this.totalCompleted--;
        }
        this.error = 'Failed to update task.';
        console.error(err);
      }
    });
  }

  deleteTask(taskId: string) {
    this.taskService.deleteTask(taskId).subscribe({
      next: () => this.loadTasks(),
      error: (err) => {
        this.error = 'Failed to delete task.';
        console.error(err);
      }
    });
  }

  // Editing state
  editingTaskId: string | null = null;
  editTaskData: Partial<Task> & { subtasks: Task['subtasks'] } = { subtasks: [] };
  newSubtaskTitle = '';

  startEdit(task: Task) {
    this.editingTaskId = task._id;
    this.editTaskData = JSON.parse(JSON.stringify(task)); // Deep copy to avoid reference issues
    if (!this.editTaskData.subtasks) {
      this.editTaskData.subtasks = [];
    }
    if (this.editTaskData.dueDate) {
      this.editTaskData.dueDate = new Date(this.editTaskData.dueDate).toISOString().split('T')[0];
    }
  }

  // Subtask logic
  addSubtask() {
    if (this.newSubtaskTitle.trim()) {
      this.editTaskData.subtasks.push({
        title: this.newSubtaskTitle,
        completed: false
      });
      this.newSubtaskTitle = '';
    }
  }

  removeSubtask(index: number) {
    this.editTaskData.subtasks.splice(index, 1);
  }

  toggleSubtask(subtask: Task['subtasks'][number]) {
    subtask.completed = !subtask.completed;
  }

  saveEdit(task: Task) {
    const previousTask = { ...task };
    Object.assign(task, this.editTaskData);
    this.editingTaskId = null;

    const updates = {
      title: this.editTaskData.title,
      description: this.editTaskData.description,
      status: this.editTaskData.status,
      priority: this.editTaskData.priority,
      category: this.editTaskData.category,
      dueDate: this.editTaskData.dueDate || null,
      subtasks: this.editTaskData.subtasks,
    };
    this.taskService.updateTask(task._id, updates).subscribe({
      next: () => this.loadTasks(),
      error: (err) => {
        Object.assign(task, previousTask);
        this.error = 'Failed to update task.';
        console.error(err);
      }
    });
  }

  cancelEdit() {
    this.editingTaskId = null;
    this.newSubtaskTitle = '';
  }

  get filteredAndSortedTasks(): Task[] {
    return [...this.tasks];
  }

  get pendingTasks(): Task[] {
    return this.filteredAndSortedTasks.filter(t => t.status !== 'completed');
  }

  get completedTasks(): Task[] {
    return this.filteredAndSortedTasks.filter(t => t.status === 'completed');
  }

  // Drag and Drop
  get canReorder() {
    return this.sortBy === 'manual' &&
      !this.searchQuery.trim() &&
      this.tasks.length === this.filteredTotal &&
      this.filteredTotal <= 1000;
  }

  drop(
    event: Pick<CdkDragDrop<Task[]>, 'previousIndex' | 'currentIndex'>,
    status: 'pending' | 'completed'
  ) {
    if (!this.canReorder) return;
    const currentTasksArray = status === 'completed' ? this.completedTasks : this.pendingTasks;
    
    // Perform local reorder
    moveItemInArray(currentTasksArray, event.previousIndex, event.currentIndex);

    // Update the 'order' field based on new indices
    currentTasksArray.forEach((task, index) => {
      task.order = index;
    });
    this.tasks.sort((first, second) =>
      (first.order ?? 0) - (second.order ?? 0) ||
      new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime()
    );

    // Prepare payload for backend
    const reorderPayload = currentTasksArray.map(t => ({
      id: t._id,
      order: t.order
    }));

    // Send to backend
    this.taskService.reorderTasks(status, reorderPayload).subscribe({
      error: (err) => {
        this.error = 'Failed to save new order.';
        console.error(err);
        // On error, reload to get correct order from DB
        this.loadTasks();
      }
    });
  }
}
