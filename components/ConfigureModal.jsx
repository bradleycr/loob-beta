// components/ConfigureModal.jsx

import React from 'react';
import Configure from './Settings';
import useConfiguration from '../app/hooks/useConfiguration';

export default function ConfigureModal({ onClose }) {
  const { useRag, llm, similarityMetric, setConfiguration } = useConfiguration();

  return (
    <Configure
      isOpen={true}
      onClose={onClose}
      useRag={useRag}
      llm={llm}
      similarityMetric={similarityMetric}
      setConfiguration={setConfiguration}
    />
  );
}
