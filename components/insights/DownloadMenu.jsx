// Feature: Insights | Download menu: PDF or Excel for a tab or the full report
'use client'

import { ChevronDown, Download, FileSpreadsheet, FileText } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

/**
 * A button with two choices, PDF and Excel. Each is a plain link to the download route carrying what is on screen
 * (the route works out the business and outlet from the session).
 * @param {{label: string, query: string, primary?: boolean}} props `query` without format, e.g. "scope=tab&tab=overview&period=day"
 */
export function DownloadMenu({ label, query, primary = false }) {
  const href = (format) => `/api/export/insights?${query}&format=${format}`
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 text-[14px] font-semibold transition-colors motion-reduce:transition-none ${
            primary ? 'border-nets-red bg-nets-red text-white hover:bg-nets-red-hover' : 'border-line-strong bg-white text-ink-2 hover:bg-page'
          }`}
        >
          <Download className="size-4" aria-hidden="true" />
          {label}
          <ChevronDown className="size-4" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 bg-white p-1">
        <DropdownMenuItem asChild>
          <a href={href('pdf')} download className="flex min-h-11 cursor-pointer items-center gap-2 px-2 text-[14px] text-ink no-underline">
            <FileText className="size-4 text-bad" aria-hidden="true" />
            PDF <span className="text-ink-3">· to read or print</span>
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={href('xlsx')} download className="flex min-h-11 cursor-pointer items-center gap-2 px-2 text-[14px] text-ink no-underline">
            <FileSpreadsheet className="size-4 text-ok" aria-hidden="true" />
            Excel <span className="text-ink-3">· the numbers</span>
          </a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
