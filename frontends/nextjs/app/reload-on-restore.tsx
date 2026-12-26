'use client'

import { useEffect } from 'react'

// 「戻る」でブラウザがページをメモリごと復元すると、前の担当者の画面も戻るので、読み込み直す
export function ReloadOnRestore() {
  useEffect(() => {
    const reload = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', reload)
    return () => window.removeEventListener('pageshow', reload)
  }, [])
  return null
}
