// 依存を書いたファイルから、直接の依存の名前を取り出す
export type Dependencies = { runtime: string[]; dev: string[] }

const names = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((match) => match[1])

// TOML の [見出し] から次の見出しまで
const section = (text: string, title: string) => text.split(`\n[${title}]`)[1]?.split(/\n\[/)[0] ?? ''

export function parseManifest(file: string, text: string): Dependencies {
  switch (file.split('/').at(-1)) {
    case 'package.json': {
      const json = JSON.parse(text) as Record<string, Record<string, string>>
      return { runtime: Object.keys(json.dependencies ?? {}), dev: Object.keys(json.devDependencies ?? {}) }
    }
    case 'go.mod':
      // 「// indirect」は間接の依存なので数えない
      return {
        runtime: text
          .split('\n')
          .filter((line) => !line.includes('// indirect'))
          .flatMap((line) => names(line, /^(?:require )?\s*([\w.-]+\.[\w.-]+\/\S+) v\d/g)),
        dev: [],
      }
    case 'Cargo.toml': {
      const keys = (title: string) => names(`\n${section(`\n${text}`, title)}`, /\n([\w-]+)\s*=/g)
      return { runtime: keys('dependencies'), dev: keys('dev-dependencies') }
    }
    case 'Gemfile': {
      const runtime: string[] = []
      const dev: string[] = []
      let group = false
      for (const line of text.split('\n')) {
        if (/^\s*group .*\bdo\b/.test(line)) group = !line.includes(':production')
        else if (/^end\b/.test(line)) group = false
        const gem = /^\s*gem ["']([^"']+)["']/.exec(line)?.[1]
        if (gem) (group ? dev : runtime).push(gem)
      }
      return { runtime, dev }
    }
    case 'pyproject.toml': {
      const list = (key: string) => names(new RegExp(`\\n${key}\\s*=\\s*\\[([\\s\\S]*?)\\n?\\]\\s*(?:\\n|$)`).exec(`\n${text}`)?.[1] ?? '', /["']([A-Za-z0-9_.-]+)/g)
      return { runtime: list('dependencies'), dev: list('dev') }
    }
    default:
      throw new Error(`依存の読み方が分からないファイル: ${file}`)
  }
}
