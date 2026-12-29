import * as React from "react"
import { cn } from "@/lib/utils"

export interface TableProps extends React.HTMLAttributes<HTMLTableElement> {}
const Table = React.forwardRef<HTMLTableElement, TableProps>(({ className, ...props }, ref) => (
  <div className="overflow-auto border border-slate-200 rounded-xl bg-white">
    <table ref={ref} className={cn("w-full text-sm", className)} {...props} />
  </div>
))
Table.displayName = "Table"

export interface TheadProps extends React.HTMLAttributes<HTMLTableSectionElement> {}
const Thead = React.forwardRef<HTMLTableSectionElement, TheadProps>(({ className, ...props }, ref) => (
  <thead ref={ref} className={cn("bg-slate-50/50", className)} {...props} />
))
Thead.displayName = "Thead"

export interface TbodyProps extends React.HTMLAttributes<HTMLTableSectionElement> {}
const Tbody = React.forwardRef<HTMLTableSectionElement, TbodyProps>(({ className, ...props }, ref) => (
  <tbody ref={ref} className={cn("text-slate-700 divide-y divide-slate-200", className)} {...props} />
))
Tbody.displayName = "Tbody"

export interface TrProps extends React.HTMLAttributes<HTMLTableRowElement> {}
const Tr = React.forwardRef<HTMLTableRowElement, TrProps>(({ className, ...props }, ref) => (
  <tr ref={ref} className={cn("border-b border-slate-200/50 hover:bg-slate-100 transition-colors", className)} {...props} />
))
Tr.displayName = "Tr"

export interface ThProps extends React.ThHTMLAttributes<HTMLTableCellElement> {}
const Th = React.forwardRef<HTMLTableCellElement, ThProps>(({ className, ...props }, ref) => (
  <th
    ref={ref}
    className={cn("h-11 px-4 text-left align-middle font-medium text-slate-600", className)}
    {...props}
  />
))
Th.displayName = "Th"

export interface TdProps extends React.TdHTMLAttributes<HTMLTableCellElement> {}
const Td = React.forwardRef<HTMLTableCellElement, TdProps>(({ className, ...props }, ref) => (
  <td
    ref={ref}
    className={cn("p-4 align-middle", className)}
    {...props}
  />
))
Td.displayName = "Td"

export { Table, Thead, Tbody, Tr, Th, Td }
