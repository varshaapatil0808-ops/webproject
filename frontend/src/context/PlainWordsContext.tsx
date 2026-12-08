import React, { createContext, useContext, useState } from 'react';

interface PlainWordsContextValue {
  plainWords: boolean;
  setPlainWords: (enabled: boolean) => void;
  togglePlainWords: () => void;
}

const PlainWordsContext = createContext<PlainWordsContextValue>({
  plainWords: true,
  setPlainWords: () => undefined,
  togglePlainWords: () => undefined,
});

export function PlainWordsProvider({ children }: { children: React.ReactNode }) {
  const [plainWords, setPlainWords] = useState<boolean>(true);
  return (
    <PlainWordsContext.Provider
      value={{
        plainWords,
        setPlainWords,
        togglePlainWords: () => setPlainWords((v) => !v),
      }}
    >
      {children}
    </PlainWordsContext.Provider>
  );
}

export function usePlainWords() {
  return useContext(PlainWordsContext);
}
