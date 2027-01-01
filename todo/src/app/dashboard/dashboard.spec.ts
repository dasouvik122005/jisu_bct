import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { Task, TaskService, TaskPage } from '../services/task';
import { Dashboard } from './dashboard';

describe('Dashboard', () => {
  let component: Dashboard;
  let fixture: ComponentFixture<Dashboard>;
  let taskService: {
    getTasks: ReturnType<typeof vi.fn>;
    createTask: ReturnType<typeof vi.fn>;
    updateTask: ReturnType<typeof vi.fn>;
    deleteTask: ReturnType<typeof vi.fn>;
    reorderTasks: ReturnType<typeof vi.fn>;
  };

  const emptyPage: TaskPage = {
    tasks: [],
    total: 0,
    totalCompleted: 0,
    filteredTotal: 0,
    page: 1,
    pages: 1,
  };

  const makeTask = (id: string): Task => ({
    _id: id,
    title: id,
    description: '',
    subtasks: [],
    order: 0,
    status: 'pending',
    priority: 'medium',
    category: 'General',
    dueDate: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });

  beforeEach(async () => {
    taskService = {
      getTasks: vi.fn().mockReturnValue(of(emptyPage)),
      createTask: vi.fn().mockReturnValue(of(makeTask('new-task'))),
      updateTask: vi.fn().mockReturnValue(of(makeTask('task'))),
      deleteTask: vi.fn().mockReturnValue(of({ id: 'task' })),
      reorderTasks: vi.fn().mockReturnValue(of({ message: 'ok' })),
    };

    await TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [{ provide: TaskService, useValue: taskService }],
    }).compileComponents();

    fixture = TestBed.createComponent(Dashboard);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('requests the current server-side filter, sort, and search state', () => {
    component.setFilter('completed');
    expect(taskService.getTasks).toHaveBeenLastCalledWith(1, 10, 'completed', 'manual', '');

    component.setSort('priority');
    expect(taskService.getTasks).toHaveBeenLastCalledWith(1, 10, 'completed', 'priority', '');
  });

  it('only allows reordering a complete unfiltered manual-order list', () => {
    component.tasks = [makeTask('first')];
    component.filteredTotal = 2;
    expect(component.canReorder).toBe(false);

    component.tasks.push(makeTask('second'));
    expect(component.canReorder).toBe(true);

    component.searchQuery = 'first';
    expect(component.canReorder).toBe(false);
  });

  it('persists the order produced by dragging a full pending list', () => {
    component.tasks = [makeTask('first'), makeTask('second')];
    component.filteredTotal = 2;
    component.drop({ previousIndex: 0, currentIndex: 1 }, 'pending');

    expect(taskService.reorderTasks).toHaveBeenCalledWith('pending', [
      { id: 'second', order: 0 },
      { id: 'first', order: 1 },
    ]);
    expect(component.tasks.map((task) => task._id)).toEqual(['second', 'first']);
  });
});
