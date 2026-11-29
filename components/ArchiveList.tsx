'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import CaveBuddy from './CaveBuddy';
import { axisLabel, formatDate, t, type Locale } from '@/lib/i18n';
import chartMedia from '@/data/chart-media.json';
import { noBreakTitle } from '@/lib/no-break-title';

/** Charts and document screenshots are shown whole, never cropped (data/chart-media.json). */
const CHART_MEDIA = new Set(Object.keys(chartMedia.media));

export const ARCHIVE_PAGE_SIZE = 12;
export const ARCHIVE_FALLBACK_IMAGE = '/editorial-card-fallback-v7.png';

export interface ArchiveEntry {
  key: string;
  href: string;
  date: string;
  axis: string;
  title: string;
  /** Speaker line for voices: shown small under the title so the title carries only the topic. */
  byline?: string;
  summary?: string;
  imageUrl?: string;
  /** Set when the entry is (or is built around) a video; shown as a play badge + length. */
  video?: { duration?: string };
  /** 줄기(thread) 키 — 행 표시와 줄기 필터에 쓴다. */
  threads?: string[];
  /** 다른 글이 이어지는 수 — '많이 이어진 순' 정렬 */
}

export interface ArchiveFilterOptions {
  threads: { key: string; label: string; count: number }[];
}

/** 홈 대표 글 아래 '계속 파는 질문' 줄. 누르면 그 질문에 속한 글만 목록에 남는다. */
export interface ArchiveQuestion { key: string; question: string; count: number }

const FILTER_COPY = {
  ko: { all: '전체', thread: '줄기', filtered: (n: number) => `${n}편을 골랐어요.`, questions: '계속 파는 질문', pieces: (n: number) => `${n}편`, clear: '전체 기록 보기' },
  en: { all: 'All', thread: 'Thread', filtered: (n: number) => `${n} ${n === 1 ? 'piece' : 'pieces'} selected.`, questions: 'Questions still being dug', pieces: (n: number) => `${n} ${n === 1 ? 'piece' : 'pieces'}`, clear: 'Show every record' },
} as const;

function normalize(value: string) {
  return value.normalize('NFKC').toLocaleLowerCase('ko-KR').replace(/\s+/g, ' ').trim();
}

function ArchiveMeta({ axis, date, locale }: { axis: string; date: string; locale: Locale }) {
  const visual = formatDate(locale, date);
  return (
    <p className="archive-meta">
      <span className="archive-meta__axis">{axisLabel(locale, axis)}</span>
      <span className="archive-meta__dot" aria-hidden="true">·</span>
      <time dateTime={date}>{visual}</time>
    </p>
  );
}

function ArchiveThumb({ entry, priority, sizes }: { entry: ArchiveEntry; priority: boolean; sizes: string }) {
  const isFallback = !entry.imageUrl;
  const isChart = !!entry.imageUrl && CHART_MEDIA.has(entry.imageUrl);
  const video = entry.video;
  return (
    <span className={`archive-thumb${isFallback ? ' archive-thumb--sketch' : ''}${isChart ? ' archive-thumb--chart' : ''}${video ? ' archive-thumb--video' : ''}`}>
      <Image
        src={entry.imageUrl ?? ARCHIVE_FALLBACK_IMAGE}
        alt=""
        width={960}
        height={600}
        sizes={sizes}
        priority={priority}
      />
      {video && (
        <>
          <span className="archive-thumb__play" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false"><path d="M8.5 6.3v11.4c0 .8.9 1.3 1.6.9l9.1-5.7c.6-.4.6-1.3 0-1.7l-9.1-5.7c-.7-.5-1.6 0-1.6.8Z" /></svg>
          </span>
          {video.duration && <span className="archive-thumb__duration">{video.duration}</span>}
        </>
      )}
    </span>
  );
}

function videoLabel(entry: ArchiveEntry, locale: Locale) {
  if (!entry.video) return '';
  const word = t(locale).video;
  return entry.video.duration ? `${word}, ${entry.video.duration}` : word;
}

const subscribeNever = () => () => {};

export default function ArchiveList({
  entries,
  storageKey,
  featured = true,
  locale = 'ko',
  filters,
  leadAside,
  afterLead,
  questions,
}: {
  entries: ArchiveEntry[];
  storageKey: string;
  featured?: boolean;
  locale?: Locale;
  filters?: ArchiveFilterOptions;
  /** 최신 글 바로 아래 붙는 줄기 안내 (홈에서만) */
  leadAside?: ReactNode;
  /** 최신 글과 전체 목록 사이 편집 블록 — 검색·필터 중엔 숨긴다 */
  afterLead?: ReactNode;
  /** 대표 글 아래 질문 3줄 — 누르면 목록이 그 질문의 글로 좁혀진다 */
  questions?: ArchiveQuestion[];
}) {
  const L = t(locale);
  const F = FILTER_COPY[locale];
  const [expanded, setVisible] = useState(ARCHIVE_PAGE_SIZE);
  // How far this reader had opened the list earlier in the tab (read after hydration, so server and first client render agree).
  const saved = useSyncExternalStore(subscribeNever, () => Number(window.sessionStorage.getItem(`archive:${storageKey}`)) || 0, () => 0);
  const visible = Math.max(expanded, saved > ARCHIVE_PAGE_SIZE ? Math.min(saved, entries.length) : 0);
  const [query, setQuery] = useState('');
  const [threadFilter, setThreadFilter] = useState<string | null>(null);
  const [revealFrom, setRevealFrom] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const searchIndex = useMemo(
    () => entries.map((entry) => normalize(`${entry.title} ${entry.byline ?? ''} ${entry.summary ?? ''} ${entry.axis} ${axisLabel(locale, entry.axis)}`)),
    [entries, locale],
  );
  const trimmed = normalize(query);
  const matches = useMemo(() => {
    if (!trimmed) return null;
    const terms = trimmed.split(' ');
    return new Set(entries.flatMap((entry, index) => (terms.every((term) => searchIndex[index].includes(term)) ? [entry.key] : [])));
  }, [entries, searchIndex, trimmed]);

  const filtering = threadFilter !== null;
  const filtered = useMemo(() => {
    if (!filtering) return null;
    const list = entries.filter((entry) => !threadFilter || entry.threads?.includes(threadFilter));
    return list;
  }, [entries, filtering, threadFilter]);
  const pool = filtered ?? entries;

  const searching = matches !== null || filtered !== null;
  const showFeatured = featured && !searching && entries.length > 0;
  const lead = showFeatured ? entries[0] : null;
  const rows = showFeatured ? entries.slice(1) : pool;
  const isMatch = (key: string) => (matches ? matches.has(key) : true);
  const limit = searching ? Number.POSITIVE_INFINITY : Math.max(0, visible - (showFeatured ? 1 : 0));
  const shown = searching ? rows.filter((entry) => isMatch(entry.key)).length : Math.min(rows.length, limit);

  const showMore = () => {
    const next = Math.min(visible + ARCHIVE_PAGE_SIZE, entries.length);
    setRevealFrom(visible - (showFeatured ? 1 : 0));
    setVisible(next);
    window.sessionStorage.setItem(`archive:${storageKey}`, String(next));
  };

  const remaining = entries.length - Math.min(visible, entries.length);
  const pick = (current: string | null, set: (value: string | null) => void, value: string | null) => () => set(current === value ? null : value);
  const chip = (label: string, count: number | null, on: boolean, onClick: () => void, key: string) => (
    <button key={key} type="button" className="ccx-chip" aria-pressed={on} onClick={onClick}>{label}{count !== null && <span>{count}</span>}</button>
  );

  return (
    <div className="archive" data-searching={searching ? 'true' : 'false'}>
      {lead && (
        <div className="ccx-lead">
          <Link className="archive-lead" href={lead.href} data-axis={lead.axis}>
            <ArchiveThumb entry={lead} priority sizes="(max-width: 900px) 100vw, 640px" />
            <span className="archive-lead__copy">
              <ArchiveMeta axis={lead.axis} date={lead.date} locale={locale} />
              <h2>{noBreakTitle(lead.title)}{lead.video && <span className="sr-only">, {videoLabel(lead, locale)}</span>}</h2>
              {lead.byline && <span className="archive-byline">{lead.byline}</span>}
              {lead.summary && <span className="archive-lead__summary">{lead.summary}</span>}
            </span>
          </Link>
          {leadAside}
        </div>
      )}
      {!searching && afterLead}
      {questions && questions.length > 0 && (
        <nav className="ccx-qrow" aria-label={F.questions}>
          <span className="ccx-k">{F.questions}</span>
          <ol className="ccx-qlist">
            {questions.map((item) => (
              <li key={item.key}>
                <button
                  type="button"
                  className="ccx-qbtn"
                  aria-pressed={threadFilter === item.key}
                  data-thread={item.key}
                  onClick={pick(threadFilter, setThreadFilter, item.key)}
                >
                  <span className="ccx-qbtn__q">{item.question}</span>
                  <span className="ccx-qbtn__n">{F.pieces(item.count)}</span>
                </button>
              </li>
            ))}
          </ol>
          {threadFilter !== null && (
            <button type="button" className="ccx-qclear" onClick={() => setThreadFilter(null)}>{F.clear}</button>
          )}
        </nav>
      )}
      <div className="archive-search" role="search">
        <label className="sr-only" htmlFor={`archive-search-${storageKey}`}>{L.searchLabel}</label>
        <svg className="archive-search__icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <circle cx="8.5" cy="8.5" r="5.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="m13 13 4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <input
          ref={inputRef}
          id={`archive-search-${storageKey}`}
          className="archive-search__input"
          type="search"
          value={query}
          placeholder={L.searchPlaceholder}
          autoComplete="off"
          enterKeyHint="search"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Escape') setQuery(''); }}
        />
        <kbd className="archive-search__hint" aria-hidden="true">/</kbd>
      </div>
      {filters && (
        <div className="ccx-filters">
          {filters.threads.length > 0 && (
            <div className="ccx-frow" role="group" aria-label={F.thread}>
              <span className="ccx-fl">{F.thread}</span>
              {chip(F.all, null, threadFilter === null, () => setThreadFilter(null), 'all')}
              {filters.threads.map((item) => chip(item.label, item.count, threadFilter === item.key, pick(threadFilter, setThreadFilter, item.key), item.key))}
            </div>
          )}
        </div>
      )}
      <p className="archive-status" role="status" aria-live="polite">
        {matches ? (matches.size ? L.searchFound(matches.size) : L.searchNone) : filtered ? F.filtered(filtered.length) : ''}
      </p>

      <ol className="archive-list">
        {rows.map((entry, index) => {
          const hidden = searching ? !isMatch(entry.key) : index >= limit;
          const reveal = !searching && revealFrom !== null && index >= revealFrom && index < limit;
          return (
            <li
              key={entry.key}
              className={`archive-row${reveal ? ' archive-row--reveal' : ''}`}
              data-axis={entry.axis}
              hidden={hidden}
              style={reveal ? ({ '--reveal-index': index - (revealFrom ?? 0) } as CSSProperties) : undefined}
            >
              <Link className="archive-row__link" href={entry.href}>
                <ArchiveThumb entry={entry} priority={false} sizes="(max-width: 900px) 112px, 208px" />
                <span className="archive-row__copy">
                  <ArchiveMeta axis={entry.axis} date={entry.date} locale={locale} />
                  <h2>{noBreakTitle(entry.title)}{entry.video && <span className="sr-only">, {videoLabel(entry, locale)}</span>}</h2>
                  {entry.byline && <span className="archive-byline">{entry.byline}</span>}
                  {entry.summary && <span className="archive-row__summary">{entry.summary}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>

      {!searching && remaining > 0 && (
        <button ref={moreRef} type="button" className="archive-more" onClick={showMore}>
          {L.more}
          <span className="archive-more__count">{Math.min(visible, entries.length)} / {entries.length}</span>
        </button>
      )}
      {searching && shown === 0 && <div className="archive-empty"><CaveBuddy mood="lost"><strong>{L.searchEmptyTitle}</strong><span>{L.searchEmptyBody}</span></CaveBuddy></div>}
    </div>
  );
}
