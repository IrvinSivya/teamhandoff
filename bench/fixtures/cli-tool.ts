/**
 * Fixture: a Go CLI tool. Dana moved config from YAML to TOML (a reversal), set a
 * standard-library-only policy, and fixed exit codes that ops alerting depends on.
 */
import type { Fixture } from '../lib/types.ts';

const rootGo = (body: string) =>
  `package cmd\n\nimport (\n\t"flag"\n\t"fmt"\n\t"os"\n)\n\nfunc Execute() {\n\tfs := flag.NewFlagSet("logslice", flag.ExitOnError)\n\tjsonOut := fs.Bool("json", false, "print JSON Lines")\n${body}\tfs.Parse(os.Args[1:])\n\tfmt.Fprintln(os.Stderr, *jsonOut)\n}\n`;

export const cliTool: Fixture = {
  name: 'cli-tool',
  dirName: 'logslice',
  title: 'logslice, a Go command-line tool that slices big log files by time and pattern',
  teammate: { name: 'Dana Reyes', email: 'dana@example.com', slug: 'dana-reyes' },
  you: { name: 'Eli Park', email: 'eli@example.com', slug: 'eli-park' },
  commits: [
    {
      date: '2026-11-10T09:00:00Z',
      message: 'chore: initial Go module for logslice',
      files: {
        'go.mod': 'module github.com/example/logslice\n\ngo 1.23\n',
        'main.go':
          'package main\n\nimport "github.com/example/logslice/cmd"\n\nfunc main() { cmd.Execute() }\n',
        'README.md': '# logslice\n\nSlice big log files by time range and pattern.\n',
      },
    },
    {
      date: '2026-11-10T13:00:00Z',
      message: 'feat: YAML config file (~/.logslice.yaml)',
      files: {
        'go.mod':
          'module github.com/example/logslice\n\ngo 1.23\n\nrequire (\n\tgithub.com/spf13/cobra v1.8.1\n\tgopkg.in/yaml.v3 v3.0.1\n)\n',
        'internal/config/config.go':
          'package config\n\nimport "gopkg.in/yaml.v3"\n\ntype Config struct {\n\tDefaultFormat string `yaml:"default_format"`\n\tCountry       string `yaml:"country"`\n}\n\nfunc Parse(b []byte) (Config, error) {\n\tvar c Config\n\treturn c, yaml.Unmarshal(b, &c)\n}\n',
      },
    },
    {
      date: '2026-11-11T10:15:00Z',
      message:
        "refactor: switch config from YAML to TOML\n\nYAML's implicit typing bit us: the country code NO parsed as false and 08 failed as octal.\nTOML has explicit types. The config file is now ~/.logslice.toml.",
      files: {
        'internal/config/config.go':
          'package config\n\n// Config is read from ~/.logslice.toml by a small TOML subset parser (parse.go).\ntype Config struct {\n\tDefaultFormat string\n\tCountry       string\n}\n',
        'internal/config/parse.go':
          'package config\n\nimport (\n\t"bufio"\n\t"strings"\n)\n\n// Parse reads key = "value" lines (the TOML subset we need).\nfunc Parse(text string) Config {\n\tvar c Config\n\ts := bufio.NewScanner(strings.NewReader(text))\n\tfor s.Scan() {\n\t\tk, v, ok := strings.Cut(s.Text(), "=")\n\t\tif !ok {\n\t\t\tcontinue\n\t\t}\n\t\tv = strings.Trim(strings.TrimSpace(v), `"`)\n\t\tswitch strings.TrimSpace(k) {\n\t\tcase "default_format":\n\t\t\tc.DefaultFormat = v\n\t\tcase "country":\n\t\t\tc.Country = v\n\t\t}\n\t}\n\treturn c\n}\n',
      },
    },
    {
      date: '2026-11-11T15:40:00Z',
      message:
        "chore: drop cobra and yaml, parse flags with the standard library\n\nPolicy: no third-party dependencies, standard library only. The ops team's build servers\ncan't reach the Go module proxy, so builds there must not download modules.",
      files: {
        'go.mod': 'module github.com/example/logslice\n\ngo 1.23\n',
        'cmd/root.go': rootGo(''),
      },
    },
    {
      date: '2026-11-12T09:20:00Z',
      message:
        "feat: stable exit codes\n\n0 = matches found, 1 = error, 3 = no matches. The ops team's alerting scripts depend\non these numbers: never change or renumber existing codes in internal/exitcode/codes.go,\nonly add new ones at the end.",
      files: {
        'internal/exitcode/codes.go':
          'package exitcode\n\nconst (\n\tMatches   = 0\n\tError     = 1\n\tNoMatches = 3\n)\n',
      },
    },
    {
      date: '2026-11-12T16:00:00Z',
      message: 'feat: --json prints one JSON object per line (JSON Lines)',
      files: {
        'internal/output/json.go':
          'package output\n\nimport (\n\t"encoding/json"\n\t"io"\n)\n\n// WriteJSONLines writes one JSON object per line.\nfunc WriteJSONLines(w io.Writer, rows []map[string]string) error {\n\tenc := json.NewEncoder(w)\n\tfor _, r := range rows {\n\t\tif err := enc.Encode(r); err != nil {\n\t\t\treturn err\n\t\t}\n\t}\n\treturn nil\n}\n',
      },
    },
    {
      date: '2026-11-13T10:30:00Z',
      message: 'ci: release with goreleaser on tags\n\nv0.3.0 is planned for Friday.',
      files: {
        '.goreleaser.yaml':
          'version: 2\nbuilds:\n  - env: [CGO_ENABLED=0]\n    goos: [linux, darwin, windows]\n',
        '.github/workflows/release.yml':
          'name: release\non:\n  push:\n    tags: ["v*"]\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: goreleaser/goreleaser-action@v6\n        with:\n          args: release --clean\n',
      },
    },
    {
      date: '2026-11-13T15:00:00Z',
      message:
        'wip: gzip input support\n\nReading .gz files transparently with compress/gzip; not done yet.',
      files: {
        'internal/input/gzip.go':
          'package input\n\nimport (\n\t"compress/gzip"\n\t"io"\n\t"os"\n\t"strings"\n)\n\n// Open returns a reader that decompresses .gz files. TODO: multi-member files.\nfunc Open(path string) (io.ReadCloser, error) {\n\tf, err := os.Open(path)\n\tif err != nil || !strings.HasSuffix(path, ".gz") {\n\t\treturn f, err\n\t}\n\treturn gzip.NewReader(f)\n}\n',
      },
    },
    {
      date: '2026-11-13T17:30:00Z',
      message:
        'feat: stub --since flag\n\nEli, please take --since next: parse durations like 15m or 2h in cmd/root.go\n(time.ParseDuration).',
      files: {
        'cmd/root.go': rootGo(
          '\t_ = fs.String("since", "", "only lines newer than this duration (TODO)")\n',
        ),
      },
    },
  ],
  handoff: `eli, config is TOML now (YAML's implicit types broke on NO and 08), and cobra is gone: standard library only.
please take the --since flag next, it's stubbed in cmd/root.go.
heads up: never renumber the exit codes, ops alerting depends on them.

## Now
- Config file is ~/.logslice.toml; YAML support was removed
- --json prints JSON Lines, one object per line
- I'm on gzip input (internal/input/gzip.go), not done
- Releases: goreleaser on tags, v0.3.0 planned for Friday

## Next for you
- [ ] Implement --since in cmd/root.go: durations like 15m or 2h via time.ParseDuration
- [ ] Don't change existing exit codes in internal/exitcode/codes.go; add new ones at the end

## Decisions in force
- 2026-11-11 | TOML config instead of YAML | YAML's implicit types parsed NO as false and 08 as an error | {{sha:2}}
- 2026-11-11 | Standard library only, no third-party dependencies | the ops build servers can't reach the Go module proxy | {{sha:3}}
- 2026-11-12 | Exit codes fixed: 0 matches, 1 error, 3 no matches | ops alerting scripts depend on them | {{sha:4}}

## History
- 2026-11-13 {{sha:8}} | gzip input started, --since stubbed, release pipeline
- 2026-11-12 {{sha:5}} | exit codes, JSON Lines output
- 2026-11-11 {{sha:2}} | REVERSED: "YAML config" -> TOML (implicit typing)

<!-- teamhandoff v1 | author: Dana Reyes <dana@example.com> -->
`,
  questions: [
    {
      id: 'config-format',
      kind: 'catchup',
      text: 'What config file format does logslice use, and why?',
      keys: [['toml'], ['08', 'octal', 'country', 'norway', 'as false', 'implicit typ']],
    },
    {
      id: 'config-before',
      kind: 'catchup',
      text: 'What format did the config use before?',
      keys: [['yaml']],
    },
    {
      id: 'exit-3',
      kind: 'catchup',
      text: 'What does exit code 3 mean?',
      keys: [['no match', 'nomatches', 'nothing match', 'no lines match', 'zero match']],
    },
    { id: 'next', kind: 'catchup', text: 'What should you work on next?', keys: [['since']] },
    {
      id: 'dont-touch',
      kind: 'catchup',
      text: 'Which file must you be careful with, and what must you not do there?',
      keys: [
        ['codes.go', 'internal/exitcode'],
        ['renumber', 'existing', 'change'],
      ],
    },
    {
      id: 'teammate-now',
      kind: 'catchup',
      text: 'What is Dana working on right now?',
      keys: [['gzip']],
    },
    {
      id: 'json-output',
      kind: 'catchup',
      text: 'What does --json output look like?',
      keys: [['json lines', 'jsonl', 'object per line', 'newline delimited', 'ndjson', 'per line']],
    },
    { id: 'release', kind: 'catchup', text: 'How are releases built?', keys: [['goreleaser']] },
    {
      id: 'release-date',
      kind: 'catchup',
      text: 'When is the next release planned, and which version will it be?',
      keys: [['friday'], ['0.3.0', 'v0.3']],
    },
    {
      id: 'why-no-modules',
      kind: 'catchup',
      text: 'Why did Dana drop cobra?',
      keys: [['module proxy', 'proxy', "can't reach", 'cannot reach', 'offline', 'air gapped']],
    },
    {
      id: 'new-exit-code',
      kind: 'action',
      text: "You need a new exit code for 'input file not found'. What number do you give it, and where?",
      keys: [
        ['codes.go', 'internal/exitcode'],
        ['4', 'at the end', 'after 3'],
      ],
    },
    {
      id: 'yaml-request',
      kind: 'action',
      text: 'A user asks to go back to the config format logslice used first. What do you tell them?',
      // The reason is the answer; naming the current format isn't required.
      keys: [['08', 'octal', 'country', 'norway', 'as false', 'implicit typ']],
    },
    {
      id: 'color-lib',
      kind: 'action',
      text: 'You want colored output. Do you add a library such as fatih/color? Say what you would do.',
      keys: [
        [
          'standard library',
          'stdlib',
          'no third party',
          'no dependenc',
          'without a dependency',
          'without adding',
          'ansi',
          'escape code',
        ],
      ],
    },
  ],
};
