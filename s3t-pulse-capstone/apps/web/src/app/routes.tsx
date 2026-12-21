import type { RouteObject } from 'react-router';
import { DossierPage } from '../pages/DossierPage.tsx';
import { NotFoundPage } from '../pages/NotFoundPage.tsx';
import { ReelsPage } from '../pages/ReelsPage.tsx';
import { TrackerPage } from '../pages/TrackerPage.tsx';
import { Layout } from './Layout.tsx';
import { RouteError } from './RouteError.tsx';

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <ReelsPage /> },
      { path: 'dossier/:id', element: <DossierPage /> },
      { path: 'tracker', element: <TrackerPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
