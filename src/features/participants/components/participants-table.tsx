import { useEffect, useState } from 'react'
import {
  type SortingState,
  type VisibilityState,
  flexRender,
  getCoreRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table'
import { cn } from '@/lib/utils'
import { usePermissions } from '@/hooks/use-permissions'
import { type NavigateFn, useTableUrlState } from '@/hooks/use-table-url-state'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { DataTablePagination, DataTableToolbar } from '@/components/data-table'
import { TableSkeleton } from '@/components/data-table/table-skeleton'
import { useParticipantsCRUD } from '../context/participants-context'
import {
  ageGroupOptions,
  genderOptions,
  kelompokOptions,
  kategoriOptions,
  statusOptions,
} from '../data/data'
import { DataTableBulkActions } from './data-table-bulk-actions'
import { participantsColumns as columns } from './participants-columns'

type DataTableProps = {
  search: Record<string, unknown>
  navigate: NavigateFn
}

export function ParticipantsTable({ search, navigate }: DataTableProps) {
  const { participants: data, isLoading } = useParticipantsCRUD()
  const { role } = usePermissions()

  // Local UI-only states
  const [rowSelection, setRowSelection] = useState({})
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({})
  const [sorting, setSorting] = useState<SortingState>([])

  // Synced with URL states
  const {
    columnFilters,
    onColumnFiltersChange,
    pagination,
    onPaginationChange,
    ensurePageInRange,
  } = useTableUrlState({
    search,
    navigate,
    pagination: { defaultPage: 1, defaultPageSize: 10 },
    globalFilter: { enabled: false },
    columnFilters: [
      { columnId: 'name', searchKey: 'name', type: 'string' },
      { columnId: 'kelompok', searchKey: 'kelompok', type: 'array' },
      { columnId: 'kategori', searchKey: 'kategori', type: 'array' },
      { columnId: 'gender', searchKey: 'gender', type: 'array' },
      { columnId: 'age', searchKey: 'ageGroup', type: 'array' },
      { columnId: 'status', searchKey: 'status', type: 'array' },
    ],
  })

  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      pagination,
      rowSelection,
      columnFilters,
      columnVisibility,
    },
    enableRowSelection: true,
    onPaginationChange,
    onColumnFiltersChange,
    onRowSelectionChange: setRowSelection,
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    getPaginationRowModel: getPaginationRowModel(),
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
  })

  useEffect(() => {
    ensurePageInRange(table.getPageCount())
  }, [table, ensurePageInRange])

  return (
    <div
      className={cn(
        'max-sm:has-[div[role="toolbar"]]:mb-16',
        'flex flex-1 flex-col gap-4'
      )}
    >
      <DataTableToolbar
        table={table}
        searchPlaceholder='Cari nama peserta...'
        searchKey='name'
        wrapFilters
        filters={[
          // TM: hide kelompok filter (data is already scoped)
          ...(role !== 'team_manager'
            ? [
                {
                  columnId: 'kelompok',
                  title: 'Kelompok',
                  options: kelompokOptions.map((k) => ({
                    label: k.label,
                    value: k.value,
                  })),
                },
              ]
            : []),
          {
            columnId: 'kategori',
            title: 'Kategori',
            options: kategoriOptions.map((k) => ({
              label: k.label,
              value: k.value,
            })),
          },
          {
            columnId: 'gender',
            title: 'Jenis Kelamin',
            options: [...genderOptions],
          },
          {
            columnId: 'age',
            title: 'Kelompok Usia',
            options: [...ageGroupOptions],
          },
          {
            columnId: 'status',
            title: 'Status',
            options: statusOptions.map((s) => ({
              label: s.label,
              value: s.value,
            })),
          },
        ]}
      />
      <div className='overflow-hidden rounded-md border'>
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className='group/row'>
                {headerGroup.headers.map((header) => {
                  return (
                    <TableHead
                      key={header.id}
                      colSpan={header.colSpan}
                      className={cn(
                        'bg-background group-hover/row:bg-muted group-data-[state=selected]/row:bg-muted',
                        header.column.columnDef.meta?.className,
                        header.column.columnDef.meta?.thClassName
                      )}
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          {isLoading ? (
            <TableSkeleton columns={table.getAllColumns().length} />
          ) : (
            <TableBody>
              {table.getRowModel().rows?.length ? (
                table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    data-state={row.getIsSelected() && 'selected'}
                    className='group/row'
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell
                        key={cell.id}
                        className={cn(
                          'bg-background group-hover/row:bg-muted group-data-[state=selected]/row:bg-muted',
                          cell.column.columnDef.meta?.className,
                          cell.column.columnDef.meta?.tdClassName
                        )}
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className='h-24 text-center text-muted-foreground'
                  >
                    {columnFilters.length > 0 ? (
                      'Tidak ada peserta yang cocok dengan filter.'
                    ) : (
                      <>
                        Belum ada peserta. Klik <strong>Tambah Peserta</strong>{' '}
                        untuk menambah satu.
                      </>
                    )}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          )}
        </Table>
      </div>
      <DataTablePagination table={table} className='mt-auto' />
      <DataTableBulkActions table={table} />
    </div>
  )
}
