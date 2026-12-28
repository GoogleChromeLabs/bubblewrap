/*
 * Copyright 2019 Google Inc. All Rights Reserved.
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

import {AndroidSdkTools, Config, JdkHelper, Log, ConsoleLog} from '@bubblewrap/core';
import {ParsedArgs} from 'minimist';

const DEFAULT_APK_FILE = './app-release-signed.apk';

const PARAMETERS_TO_IGNORE = ['--verbose', '-r'];

// Bubblewrap parameters that take a value, as `--param=value` or as `--param value`.
const PARAMETERS_WITH_VALUE_TO_IGNORE = ['--apkFile', '--config', '--fetchEngine'];

/**
 * Removes the `install` command and the parameters used by Bubblewrap, with their values, from the
 * command line arguments.
 * @param {string[]} args the arguments given to Bubblewrap. Parameters can be before `install`.
 * @returns {string[]} the extra arguments, to be passed through to `adb`.
 */
function getPassthroughArgs(args: string[]): string[] {
  const passthroughArgs: string[] = [];
  let commandFound = false;
  for (let i = 0; i < args.length; i++) {
    const name = args[i].split('=')[0];
    if (PARAMETERS_WITH_VALUE_TO_IGNORE.includes(name)) {
      // For `--param value`, the value is the next argument, unless that is another parameter.
      if (args[i] === name && i + 1 < args.length && !args[i + 1].startsWith('-')) {
        i++;
      }
    } else if (!commandFound && args[i] === 'install') {
      commandFound = true;
    } else if (!PARAMETERS_TO_IGNORE.includes(name)) {
      passthroughArgs.push(args[i]);
    }
  }
  return passthroughArgs;
}

export async function install(
    args: ParsedArgs, config: Config, log: Log = new ConsoleLog('install')): Promise<boolean> {
  const jdkHelper = new JdkHelper(process, config);
  const androidSdkTools = await AndroidSdkTools.create(process, config, jdkHelper, log);
  const apkFile = args.apkFile || DEFAULT_APK_FILE;
  if (args.verbose) {
    log.setVerbose(true);
  }

  // parameter 0 would be the path to 'node', followed by `bubblewrap.js` at 1. So, we want to start
  // collecting args from parameter 2 and ignore `install` and the ones used by Bubblewrap. Extra
  // parameters are passed through to `adb`.
  const originalArgs = getPassthroughArgs(process.argv.slice(2));
  await androidSdkTools.install(apkFile, originalArgs);
  return true;
}
