import {lazy, Suspense} from 'react';

const Lab = import.meta.env.DEV ? lazy(() => import('./ReplyLab')) : null;

export function ReplyLabButton({compact = false}: {compact?: boolean}) {
  return Lab ? <Suspense fallback={null}><Lab compact={compact}/></Suspense> : null;
}
