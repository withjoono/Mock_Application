/**
 * 내 수능 성적(가채점 원점수 → 예상 성적)과 대학별 환산점수 계산 상태.
 *
 * 성적은 T정시 백엔드에 저장된다(T정시 웹과 같은 데이터). 이 컨텍스트는
 *   1) 로그인하면 저장된 원점수·예상 성적을 불러오고
 *   2) 원점수를 저장하고
 *   3) 성적이 바뀌었을 때만 T정시에 대학별 환산점수 계산을 맡긴다.
 *
 * 환산점수 계산은 모집단위 수천 건을 도는 무거운 작업이고 T정시(운영 중)가 처리한다.
 * 앱을 열 때마다 부르지 않도록, 마지막으로 계산을 맡긴 성적의 지문(해시)을 기기에 적어 두고
 * 성적이 달라졌을 때(앱에서 저장 · T정시에서 수정 · 매칭표 갱신)만 다시 부른다.
 */
import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuthContext } from './AuthContext';
import {
  calculateJungsiScoresAPI,
  fetchScoreEditStatusAPI,
  fetchSunungRawInputAPI,
  saveSunungRawInputAPI,
  ISaveSunungRawInput,
  IScoreEditStatus,
  ISunungRawInputResponse,
} from '../api/features/sunung';
import { fetchMyStanding, MyStanding } from '../api/features/tjungsi';

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';
type CalcStatus = 'idle' | 'running' | 'done' | 'failed';

interface SunungScoreContextType {
  /** 저장된 원점수와 예상 성적. 아직 불러오지 않았거나 비로그인이면 null */
  rawInput: ISunungRawInputResponse | null;
  /** 성적 수정 가능 횟수 (못 불러오면 null — 입력은 그대로 된다) */
  editStatus: IScoreEditStatus | null;
  status: LoadStatus;
  error: string | null;
  /** 대학별 환산점수 계산 상태 */
  calcStatus: CalcStatus;
  /** 환산점수 계산에 쓸 성적이 있는가 (가채점 예상 성적이 완성됐거나 성적표 점수가 있다) */
  hasUsableScore: boolean;
  /** 표점합·내 누백 (T정시 계산). 성적이 없거나 아직 못 불러왔으면 null */
  standing: MyStanding | null;
  refresh: () => Promise<void>;
  /** 원점수 저장. 실패하면 예외를 그대로 던진다(화면이 서버 문구를 보여준다) */
  save: (body: ISaveSunungRawInput) => Promise<ISunungRawInputResponse>;
  /**
   * 대학별 환산점수 계산을 맡기고 끝날 때까지 기다린다. 성공하면 true.
   * force=false 면 이번 실행에서 이미 끝난 계산을 다시 하지 않는다.
   */
  ensureCalculated: (force?: boolean) => Promise<boolean>;
}

const SunungScoreContext = createContext<SunungScoreContextType | undefined>(undefined);

interface CalcJob {
  promise: Promise<boolean>;
  startedAt: number;
  settled: boolean;
  ok: boolean;
}

const fingerprintKey = (memberId: string) => `tmoji.sunung.calculated.${memberId}`;

/** 성적 내용을 되돌릴 수 없는 짧은 지문으로 (기기에 점수 자체를 적어 두지 않는다) */
function scoreFingerprint(input: ISunungRawInputResponse): string | null {
  if (!input.scoreSource) return null;
  const parts = [
    input.scoreSource,
    input.raw?.updatedAt ?? '',
    ...(input.estimate?.subjects ?? []).map(
      (s) => `${s.code}:${s.standardScore ?? ''}:${s.grade ?? ''}:${s.percentile ?? ''}`,
    ),
  ].join('|');
  let hash = 5381;
  for (let i = 0; i < parts.length; i++) hash = ((hash << 5) + hash + parts.charCodeAt(i)) | 0;
  return `${parts.length}.${hash >>> 0}`;
}

const messageOf = (e: any, fallback: string): string => {
  const message = e?.response?.data?.message;
  if (Array.isArray(message)) return message.join('\n');
  return typeof message === 'string' && message ? message : fallback;
};

export function SunungScoreProvider({ children }: { children: ReactNode }) {
  const { userId, isAuthenticated } = useAuthContext();
  const [rawInput, setRawInput] = useState<ISunungRawInputResponse | null>(null);
  const [editStatus, setEditStatus] = useState<IScoreEditStatus | null>(null);
  const [status, setStatus] = useState<LoadStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [calcStatus, setCalcStatus] = useState<CalcStatus>('idle');
  const [standing, setStanding] = useState<MyStanding | null>(null);

  // 계정이 바뀌면 이전 계정의 응답이 뒤늦게 와도 버린다
  const sessionRef = useRef(0);
  const memberRef = useRef<string | null>(null);
  const latestRef = useRef<ISunungRawInputResponse | null>(null);
  const calcRef = useRef<CalcJob | null>(null);
  /** 성적이 마지막으로 바뀐 시각 — 이보다 먼저 시작한 계산은 옛 성적 기준이다 */
  const dirtyAtRef = useRef(0);

  const apply = useCallback((next: ISunungRawInputResponse) => {
    latestRef.current = next;
    setRawInput(next);
    setStatus('ready');
    setError(null);
  }, []);

  const ensureCalculated = useCallback((force = false): Promise<boolean> => {
    const last = calcRef.current;
    const current = !!last && last.startedAt >= dirtyAtRef.current;
    if (last && current && !last.settled) return last.promise; // 지금 성적으로 도는 중
    if (last && current && last.ok && !force) return Promise.resolve(true);

    const session = sessionRef.current;
    const memberId = memberRef.current;
    // 계산이 맡은 성적의 지문은 '계산 시작 시점'의 것 — 도는 동안 성적이 또 바뀌면 다음 계산이 맡는다
    const job: CalcJob = {
      promise: Promise.resolve(false),
      startedAt: Number.MAX_SAFE_INTEGER,
      settled: false,
      ok: false,
    };
    const previous = last && !last.settled ? last.promise.catch(() => false) : Promise.resolve(true);
    job.promise = previous.then(async () => {
      job.startedAt = Date.now();
      const fingerprint = latestRef.current ? scoreFingerprint(latestRef.current) : null;
      if (sessionRef.current === session) setCalcStatus('running');
      try {
        await calculateJungsiScoresAPI();
        job.ok = true;
        if (memberId && fingerprint) {
          AsyncStorage.setItem(fingerprintKey(memberId), fingerprint).catch(() => undefined);
        }
      } catch {
        job.ok = false;
      }
      job.settled = true;
      if (sessionRef.current === session && calcRef.current === job) {
        setCalcStatus(job.ok ? 'done' : 'failed');
      }
      return job.ok;
    });
    calcRef.current = job;
    return job.promise;
  }, []);

  /** 불러온 성적이 마지막으로 계산을 맡긴 성적과 다르면 다시 계산을 맡긴다 */
  const calculateIfChanged = useCallback(
    async (next: ISunungRawInputResponse, session: number) => {
      const memberId = memberRef.current;
      const fingerprint = scoreFingerprint(next);
      if (!memberId || !fingerprint) return;
      let stored: string | null = null;
      try {
        stored = await AsyncStorage.getItem(fingerprintKey(memberId));
      } catch {
        stored = null;
      }
      if (sessionRef.current !== session || stored === fingerprint) return;
      dirtyAtRef.current = Date.now();
      void ensureCalculated();
    },
    [ensureCalculated],
  );

  /** 표점합·누백 — 가·나·다군 그래프의 '내 위치' 선 */
  const loadStanding = useCallback(async (next: ISunungRawInputResponse, session: number) => {
    if (!next.scoreSource) {
      if (sessionRef.current === session) setStanding(null);
      return;
    }
    try {
      const value = await fetchMyStanding();
      if (sessionRef.current === session) setStanding(value);
    } catch {
      // 누백이 없어도 다른 기능은 그대로 된다
    }
  }, []);

  const loadEditStatus = useCallback(async (session: number) => {
    try {
      const next = await fetchScoreEditStatusAPI();
      if (sessionRef.current === session) setEditStatus(next);
    } catch {
      // 횟수 안내가 없어도 입력·저장은 된다 (서버가 한도를 넘으면 저장 때 알려 준다)
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!memberRef.current) return;
    const session = sessionRef.current;
    setStatus('loading');
    setError(null);
    try {
      const next = await fetchSunungRawInputAPI();
      if (sessionRef.current !== session) return;
      apply(next);
      void loadEditStatus(session);
      void loadStanding(next, session);
      void calculateIfChanged(next, session);
    } catch (e) {
      if (sessionRef.current !== session) return;
      setStatus('error');
      setError(messageOf(e, '성적을 불러오지 못했습니다. 네트워크를 확인해 주세요.'));
    }
  }, [apply, loadEditStatus, loadStanding, calculateIfChanged]);

  const save = useCallback(
    async (body: ISaveSunungRawInput) => {
      const session = sessionRef.current;
      const next = await saveSunungRawInputAPI(body);
      if (sessionRef.current === session) {
        dirtyAtRef.current = Date.now();
        apply(next);
        void loadEditStatus(session);
        void loadStanding(next, session);
        if (next.scoreSource) void ensureCalculated();
      }
      return next;
    },
    [apply, loadEditStatus, loadStanding, ensureCalculated],
  );

  // 로그인·로그아웃·계정 전환
  useEffect(() => {
    sessionRef.current += 1;
    memberRef.current = isAuthenticated ? userId : null;
    latestRef.current = null;
    calcRef.current = null;
    dirtyAtRef.current = 0;
    setRawInput(null);
    setEditStatus(null);
    setStanding(null);
    setError(null);
    setCalcStatus('idle');
    setStatus('idle');
    if (isAuthenticated && userId) void refresh();
  }, [isAuthenticated, userId, refresh]);

  return (
    <SunungScoreContext.Provider
      value={{
        rawInput,
        editStatus,
        status,
        error,
        calcStatus,
        hasUsableScore: !!rawInput?.scoreSource,
        standing,
        refresh,
        save,
        ensureCalculated,
      }}
    >
      {children}
    </SunungScoreContext.Provider>
  );
}

export function useSunungScore() {
  const context = useContext(SunungScoreContext);
  if (context === undefined) {
    throw new Error('useSunungScore must be used within a SunungScoreProvider');
  }
  return context;
}
