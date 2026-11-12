export interface DemoViewer {
  id: number;
  name: string;
  email: string;
  role: 'viewer';
  avatar?: string | null;
}

const DEMO_VIEWER: DemoViewer = {
  id: 0,
  name: 'Demo Viewer',
  email: 'viewer@acme.example',
  role: 'viewer',
  avatar: null,
};

export function useAuth() {
  return {
    user: DEMO_VIEWER,
    isLoading: false,
    error: null,
    isAuthenticated: true,
    isReconnecting: false,
    refresh: () => Promise.resolve(),
    logout: () => Promise.resolve(),
  };
}
