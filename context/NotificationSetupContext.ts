import { createContext, useContext } from 'react';

type NotificationSetupContextValue = {
  completeNotificationSetup: () => Promise<void>;
};

export const NotificationSetupContext = createContext<NotificationSetupContextValue | null>(null);

export function useNotificationSetupActions() {
  const context = useContext(NotificationSetupContext);
  if (!context) {
    throw new Error('useNotificationSetupActions must be used within NotificationSetupContext.Provider');
  }
  return context;
}
