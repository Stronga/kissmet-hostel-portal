import { Fragment, useState, type KeyboardEvent, type ReactNode } from "react";
import { EmptyState } from "./EmptyState";
import { LoadingState } from "./LoadingState";

interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  loading,
  emptyMessage,
  getRowId,
  renderExpanded
}: {
  columns: Column<T>[];
  rows: T[];
  loading?: boolean;
  emptyMessage: string;
  getRowId?: (row: T) => string;
  renderExpanded?: (row: T) => ReactNode;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (loading) return <LoadingState label="Loading table..." />;
  if (!rows.length) return <EmptyState title="No records" message={emptyMessage} />;
  const expandable = Boolean(renderExpanded);

  function rowId(row: T, index: number) {
    return getRowId ? getRowId(row) : String(index);
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const next = rows[event.key === "ArrowDown" ? index + 1 : index - 1];
    if (!next) return;
    event.preventDefault();
    document.getElementById(`km-row-expand-${rowId(next, event.key === "ArrowDown" ? index + 1 : index - 1)}`)?.focus();
  }

  return (
    <div className="km-table-scroll">
      <table className="km-table">
        <thead>
          <tr>
            {expandable ? <th scope="col"><span className="km-sr-only">Details</span></th> : null}
            {columns.map((column) => (
              <th key={column.key} scope="col">{column.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const id = rowId(row, index);
            const expanded = Boolean(open[id]);
            const panelId = `km-row-panel-${id}`;
            const nameSource = columns[0]?.render(row);
            const label = typeof nameSource === "string" || typeof nameSource === "number" ? String(nameSource) : `${columns[0]?.header ?? "row"} ${index + 1}`;
            return (
              <Fragment key={id}>
                <tr>
                  {expandable ? (
                    <td className="km-table__expand">
                      <button
                        id={`km-row-expand-${id}`}
                        type="button"
                        className="km-btn km-btn--ghost"
                        aria-expanded={expanded}
                        aria-controls={panelId}
                        aria-label={`${expanded ? "Collapse" : "Expand"} ${label}`}
                        onClick={() => setOpen((current) => ({ ...current, [id]: !current[id] }))}
                        onKeyDown={(event) => moveFocus(event, index)}
                      >
                        <span aria-hidden="true">{expanded ? "▾" : "▸"}</span>
                      </button>
                    </td>
                  ) : null}
                  {columns.map((column) => (
                    <td key={column.key}>{column.render(row)}</td>
                  ))}
                </tr>
                {expandable && expanded ? (
                  <tr className="km-table__detail">
                    <td id={panelId} colSpan={columns.length + 1}>{renderExpanded?.(row)}</td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
