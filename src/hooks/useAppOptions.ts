import { useCallback, useEffect, useState } from 'react';
import {
  APP_OPTIONS_STORAGE_KEY,
  type AppOptions,
  type AtlasRuleId,
  type CompagnonRuleId,
  DEFAULT_APP_OPTIONS,
  parseAppOptions,
} from '../config/sourceBooks';

export function useAppOptions() {
  const [options, setOptions] = useState<AppOptions>(() => {
    try {
      return parseAppOptions(localStorage.getItem(APP_OPTIONS_STORAGE_KEY));
    } catch {
      return {
        atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules },
        compagnonRules: { ...DEFAULT_APP_OPTIONS.compagnonRules },
      };
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(APP_OPTIONS_STORAGE_KEY, JSON.stringify(options));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, [options]);

  const toggleAtlasRule = useCallback((rule: AtlasRuleId) => {
    setOptions((prev) => ({
      ...prev,
      atlasRules: {
        ...prev.atlasRules,
        [rule]: !prev.atlasRules[rule],
      },
    }));
  }, []);

  const toggleCompagnonRule = useCallback((rule: CompagnonRuleId) => {
    setOptions((prev) => ({
      ...prev,
      compagnonRules: {
        ...prev.compagnonRules,
        [rule]: !prev.compagnonRules[rule],
      },
    }));
  }, []);

  const setAllAtlasRules = useCallback((enabled: boolean) => {
    setOptions((prev) => ({
      ...prev,
      atlasRules: {
        pointBuy: enabled,
        optionalPaths: enabled,
        variableStartingAge: enabled,
        evilDeities: enabled,
        historicalPaths: enabled,
      },
    }));
  }, []);

  const setAllCompagnonRules = useCallback((enabled: boolean) => {
    setOptions((prev) => ({
      ...prev,
      compagnonRules: {
        peoples: enabled,
        profiles: enabled,
        prestigePaths: enabled,
        priestDomains: enabled,
      },
    }));
  }, []);

  const isAtlasRuleEnabled = useCallback(
    (rule: AtlasRuleId) => options.atlasRules[rule],
    [options.atlasRules],
  );

  const isCompagnonRuleEnabled = useCallback(
    (rule: CompagnonRuleId) => options.compagnonRules[rule],
    [options.compagnonRules],
  );

  const resetOptions = useCallback(() => {
    setOptions({
      atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules },
      compagnonRules: { ...DEFAULT_APP_OPTIONS.compagnonRules },
    });
  }, []);

  return {
    options,
    toggleAtlasRule,
    toggleCompagnonRule,
    setAllAtlasRules,
    setAllCompagnonRules,
    isAtlasRuleEnabled,
    isCompagnonRuleEnabled,
    resetOptions,
  };
}
