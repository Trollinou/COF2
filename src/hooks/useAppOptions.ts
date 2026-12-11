import { useCallback, useEffect, useState } from 'react';
import {
  APP_OPTIONS_STORAGE_KEY,
  type AppOptions,
  type AtlasRuleId,
  DEFAULT_APP_OPTIONS,
  type ExtensionSource,
  parseAppOptions,
} from '../config/sourceBooks';

export function useAppOptions() {
  const [options, setOptions] = useState<AppOptions>(() => {
    try {
      return parseAppOptions(localStorage.getItem(APP_OPTIONS_STORAGE_KEY));
    } catch {
      return {
        enabledExtensions: [],
        atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules },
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

  const toggleExtension = useCallback((ext: ExtensionSource) => {
    setOptions((prev) => {
      const exists = prev.enabledExtensions.includes(ext);
      return {
        ...prev,
        enabledExtensions: exists
          ? prev.enabledExtensions.filter((e) => e !== ext)
          : [...prev.enabledExtensions, ext],
      };
    });
  }, []);

  const toggleAtlasRule = useCallback((rule: AtlasRuleId) => {
    setOptions((prev) => ({
      ...prev,
      atlasRules: {
        ...prev.atlasRules,
        [rule]: !prev.atlasRules[rule],
      },
    }));
  }, []);

  const isExtensionEnabled = useCallback(
    (ext: ExtensionSource) => options.enabledExtensions.includes(ext),
    [options.enabledExtensions],
  );

  const isAtlasRuleEnabled = useCallback(
    (rule: AtlasRuleId) => options.atlasRules[rule],
    [options.atlasRules],
  );

  const resetOptions = useCallback(() => {
    setOptions({
      enabledExtensions: [],
      atlasRules: { ...DEFAULT_APP_OPTIONS.atlasRules },
    });
  }, []);

  return {
    options,
    toggleExtension,
    toggleAtlasRule,
    isExtensionEnabled,
    isAtlasRuleEnabled,
    resetOptions,
  };
}
