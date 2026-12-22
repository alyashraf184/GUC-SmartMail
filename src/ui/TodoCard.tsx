import { Check, ListChecks, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { Mark } from "../services/marks";
import { tickChanges, type Todo } from "../services/todos";
import { DueChip } from "./EmailCard";

/** Finished tasks stay visible under the open ones, folded away once there are several. */
const DONE_SHOWN = 2;

export function TodoCard({
  todos,
  now,
  onMark,
  renderSource
}: {
  todos: Todo[];
  now: number;
  onMark: (changes: Record<string, Mark | null>) => void;
  renderSource: (id: string) => ReactNode;
}) {
  const [removed, setRemoved] = useState<Todo | null>(null);
  const [showDone, setShowDone] = useState(false);
  const open = todos.filter((todo) => !todo.done);
  const done = todos.filter((todo) => todo.done);
  const visible = [...open, ...(showDone ? done : done.slice(0, DONE_SHOWN))];

  return (
    <section className="brief-card" aria-labelledby="todo-title">
      <h2 id="todo-title" className="brief-card-title">
        <ListChecks size={17} aria-hidden="true" /> To do
        <span className="count num">{open.length > 0 ? `${open.length} left` : "all done"}</span>
      </h2>
      {todos.length === 0 && !removed && <p className="copy">No open tasks in your mail.</p>}
      {visible.length > 0 && (
        <ul className="todos">
          {visible.map((todo) => (
            <li key={todo.key} className={todo.done ? "todo is-done" : "todo"}>
              <button type="button" className="tick" role="checkbox" aria-checked={todo.done} aria-label={todo.text} onClick={() => onMark(tickChanges(todo, todos))}>
                {todo.done && <Check size={14} strokeWidth={3} aria-hidden="true" />}
              </button>
              <div className="todo-body">
                <p className="todo-text" dir="auto">
                  {todo.text}
                </p>
                <div className="sources">
                  {todo.due && !todo.done && <DueChip deadline={todo.due} now={now} short />}
                  {renderSource(todo.item.id)}
                </div>
              </div>
              <button
                type="button"
                className="icon-btn todo-remove"
                aria-label={`Remove "${todo.text}" from the list`}
                title="Not a task for me"
                onClick={() => {
                  onMark(Object.fromEntries([todo.key, ...todo.twins].map((key) => [key, "dismissed" as const])));
                  setRemoved(todo);
                }}
              >
                <X size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {done.length > DONE_SHOWN && (
        <button type="button" className="link" onClick={() => setShowDone(!showDone)}>
          {showDone ? "Hide finished tasks" : `Show all ${done.length} finished tasks`}
        </button>
      )}
      {removed && (
        <p className="status-line" role="status">
          Removed.
          <button
            type="button"
            className="link"
            onClick={() => {
              onMark(Object.fromEntries([removed.key, ...removed.twins].map((key) => [key, null])));
              setRemoved(null);
            }}
          >
            Undo
          </button>
        </p>
      )}
    </section>
  );
}
