import { ReactNode } from 'react'

interface TabsProps {
  tabs: {
    id: string
    label: string
    content: ReactNode
    disabled?: boolean
  }[]
  activeTab: string
  onTabChange: (tabId: string) => void
}

const Tabs = ({ tabs, activeTab, onTabChange }: TabsProps) => {
  return (
    <div className="w-full">
      <div className="border-b border-slate-200 dark:border-dark-border">
        <nav className="flex space-x-1" aria-label="Tabs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                if (!tab.disabled) {
                  onTabChange(tab.id)
                }
              }}
              disabled={tab.disabled}
              className={`
                px-6 py-3 text-sm font-medium transition-all duration-200
                border-b-2
                ${
                  activeTab === tab.id
                    ? 'border-slate-900 dark:border-dark-text text-slate-900 dark:text-dark-text'
                    : tab.disabled
                    ? 'border-transparent text-slate-300 dark:text-dark-muted cursor-not-allowed'
                    : 'border-transparent text-slate-500 dark:text-dark-muted hover:text-slate-700 dark:hover:text-dark-subtle hover:border-slate-300 dark:hover:border-dark-border'
                }
              `}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>
      <div className="mt-6">
        {tabs.find((tab) => tab.id === activeTab)?.content}
      </div>
    </div>
  )
}

export default Tabs

