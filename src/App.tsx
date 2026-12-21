import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.js';
import { NavigationHistoryProvider } from './context/NavigationHistoryContext.js';
import { AppRoutes } from './routes/AppRoutes.js';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <NavigationHistoryProvider>
          <AppRoutes />
        </NavigationHistoryProvider>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
