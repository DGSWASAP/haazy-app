import { createContext, useContext, useState } from "react";

// 범위 밖에서는 기존 조회 방식과 취소 신호를 그대로 쓴다.
const ReadContext = createContext((key, signal, load) => load(signal));

function cancelled() {
  return Object.assign(new Error("조회를 취소했습니다."), { name: "AbortError" });
}

function createReader() {
  const running = new Map();
  return function read(key, signal, load) {
    if (signal.aborted) return Promise.reject(cancelled());
    let entry = running.get(key);
    if (!entry) {
      const controller = new AbortController();
      entry = { controller, subscribers: 0 };
      running.set(key, entry);
      entry.promise = Promise.resolve()
        .then(() => {
          if (controller.signal.aborted) throw cancelled();
          return load(controller.signal);
        })
        .finally(() => {
          // 같은 키의 다음 요청이 먼저 시작됐어도 그 요청은 남겨 둔다.
          if (running.get(key) === entry) running.delete(key);
        });
    }
    return new Promise((resolve, reject) => {
      entry.subscribers++;
      function abort() {
        if (--entry.subscribers === 0 && running.get(key) === entry) {
          running.delete(key);
          entry.controller.abort();
        }
        reject(cancelled());
      }
      signal.addEventListener("abort", abort, { once: true });
      entry.promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
    });
  };
}

// 완료 결과를 저장하지 않는다. 계정·방이 바뀌면 새 인스턴스를 마운트한다.
export function ReadScope({ children }) {
  const [read] = useState(createReader);
  return <ReadContext.Provider value={read}>{children}</ReadContext.Provider>;
}

export default function useScopedRead() {
  return useContext(ReadContext);
}
