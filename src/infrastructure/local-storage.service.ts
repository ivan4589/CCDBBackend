import { Injectable } from '@nestjs/common';
import { mkdir, lstat, realpath, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';

@Injectable()
export class LocalStorageService {
  // No public route or user-controlled path in phase 1.
  private readonly root = resolve('storage/private');

  async check(): Promise<void> {
    const parent = resolve('storage');
    await mkdir(parent, { recursive: true, mode: 0o700 });
    if ((await lstat(parent)).isSymbolicLink() || await realpath(parent) !== parent) {
      throw new Error('Invalid storage parent');
    }
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    if ((await lstat(this.root)).isSymbolicLink() || await realpath(this.root) !== this.root) {
      throw new Error('Invalid storage root');
    }
    const temp = await mkdtemp(join(this.root, '.health-'));
    try {
      await writeFile(join(temp, 'probe'), 'ok', { flag: 'wx', mode: 0o600 });
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  }
}
