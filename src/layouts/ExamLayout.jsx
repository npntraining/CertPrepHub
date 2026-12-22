import { Outlet } from 'react-router-dom';

export function ExamLayout() {
  return (
    <div className="min-h-screen bg-surface">
      <Outlet />
    </div>
  );
}
