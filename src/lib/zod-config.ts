import { z } from 'zod';

// The CSP has no 'unsafe-eval': skip Zod's new Function() JIT probe, which a
// strict policy reports as a violation even though Zod catches the throw.
z.config({ jitless: true });
