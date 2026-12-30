/*
 * Copyright 2026 Google Inc. All Rights Reserved.
 *
 *  Licensed under the Apache License, Version 2.0 (the "License");
 *  you may not use this file except in compliance with the License.
 *  You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License.
 */

import mock from 'mock-fs';
import {DirectoryItems} from 'mock-fs/lib/filesystem';
import {delimiter, join, resolve} from 'path';
import {findJdkPaths, getPathEntries} from '../lib/findJdkPaths';

const executable = mock.file({mode: 0o755, content: ''});

function installation(version: string, compiler = true, flat = false): DirectoryItems {
  const java = process.platform === 'win32' ? 'java.exe' : 'java';
  const javac = process.platform === 'win32' ? 'javac.exe' : 'javac';
  const home = {
    release: `JAVA_VERSION="${version}"`,
    bin: compiler ? {[java]: executable, [javac]: executable} : {[java]: executable},
  };
  return process.platform === 'darwin' && !flat ? {Contents: {Home: home}} : home;
}

async function collect(env: NodeJS.ProcessEnv): Promise<string[]> {
  const paths: string[] = [];
  for await (const path of findJdkPaths(env)) paths.push(path);
  return paths;
}

describe('findJdkPaths', () => {
  const base = resolve('discovery-fixture');
  afterEach(() => mock.restore());

  it('resolves PATH links and skips broken links, JREs and unsupported versions', async () => {
    const java = process.platform === 'win32' ? 'java.exe' : 'java';
    const bin = (name: string): string => join(base, name,
        process.platform === 'darwin' ? 'Contents/Home/bin' : 'bin');
    mock({[base]: {
      'only-runtime': installation('17.0.1', false),
      'newer': installation('21.0.1'),
      'my jdk': installation('17.0.2'),
      'linked-bin': {[java]: mock.symlink({path: join(bin('my jdk'), java)})},
      'broken-bin': {[java]: mock.symlink({path: join(base, 'missing')})},
    }});
    const path = [join(base, 'broken-bin'), bin('only-runtime'), bin('newer'),
      join(base, 'linked-bin'), bin('my jdk')].join(delimiter);
    expect(await collect({PATH: path})).toEqual([join(base, 'my jdk')]);
  });

  it('accepts quoted Windows PATH entries and the canonical Path key', () => {
    const quotedPath = '"C:\\Program Files\\Java\\bin";C:\\jdk\\bin;relative';
    const expected = ['C:\\Program Files\\Java\\bin', 'C:\\jdk\\bin'];
    expect(getPathEntries({Path: quotedPath}, 'win32')).toEqual(expected);
    expect(getPathEntries({PATH: quotedPath, Path: 'C:\\other'}, 'win32')).toEqual(expected);
    expect(getPathEntries({PATH: '', Path: quotedPath}, 'win32')).toEqual([]);
    expect(getPathEntries({PATH: '"C:\\jdk\\bin;C:\\other"'}, 'win32')).toEqual([]);
  });

  it('does not interpret Windows Path or quoting rules on POSIX', () => {
    expect(getPathEntries({Path: '/ignored'}, 'linux')).toEqual([]);
    expect(getPathEntries({PATH: '"/jdk/bin":/other/bin:relative'}, 'darwin'))
        .toEqual(['/other/bin']);
  });

  it('tries SDKMAN current first and the system directory last on Linux', async () => {
    if (process.platform === 'win32') {
      pending('SDKMAN is a Unix source');
      return;
    }
    const candidates = join(base, 'candidates');
    const java = join(candidates, 'java');
    const system = '/usr/lib/jvm/system';
    mock({
      [java]: {
        current: mock.symlink({path: join(java, 'z')}),
        a: installation('17.0.3', true, true),
        z: installation('17.0.4', true, true),
      },
      [system]: installation('17.0.5'),
    });
    const expected = [join(java, 'z'), join(java, 'a')];
    if (process.platform === 'linux') expected.push(system);
    expect(await collect({SDKMAN_CANDIDATES_DIR: candidates, SDKMAN_DIR: '/unused'}))
        .toEqual(expected);
    expect(await collect({SDKMAN_DIR: base})).toEqual(expected);
  });
});
