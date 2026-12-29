import { createRequire } from 'node:module'

// Fresh Chromium test profiles on Windows can trigger an OS sign-in probe.
// Apply Chromium's two Autofill switches only to temporary test browsers.
// See chromium/src@6ee1626275778a5ce47b4d4dea84f90a680848e4.

// The defaults below come from Playwright's chromiumSwitches.ts.
// Copyright 2017 Google Inc. All rights reserved.
// Modifications copyright (c) Microsoft Corporation.
// Licensed under Apache-2.0. See ../docs/licenses/playwright/LICENSE and NOTICE.
// Borrow the Moon reformatted the list and added a Windows-only wrapper
// that merges extra feature names into the launch options.
//
// For Playwright 1.66.1. Keep its full disabled list in a single switch.
// https://issues.chromium.org/issues/541310282
const prefix = '--disable-features='
const defaults = [
  'AvoidUnnecessaryBeforeUnloadCheckSync', 'DestroyProfileOnBrowserClose',
  'HttpsUpgrades', 'HttpsFirstBalancedModeAutoEnable', 'LensOverlay',
  'MediaRouter', 'PaintHolding', 'SuppressFullscreenFromUnfocusedView',
  'ThirdPartyStoragePartitioning', 'AvoidCorsURLLoaderRestartOnRedirect',
  'TcpPortRandomizationWin', 'OptimizationHints', 'NetworkTimeServiceQuerying',
  'AimEnabled', 'PreconnectToSearch', 'msForceBrowserSignIn',
  'msEdgeUpdateLaunchServicesPreferredVersion'
]

// Call only for Chromium launches, never on Firefox or WebKit.
export default function windowsChromeQA(options = {}, platform = process.platform) {
  if (platform !== 'win32') return options
  const { version } = createRequire(import.meta.url)('playwright/package.json')
  if (version !== '1.66.1') {
    throw new Error('Review the Chromium switches in windowsChromeQA.mjs when updating Playwright')
  }
  const disabled = new Set([...defaults, 'AutofillAiWalletPrivatePasses', 'AutofillAmbientAutofill'])
  const args = []
  for (const arg of options.args || []) {
    if (arg.startsWith(prefix)) {
      for (const feature of arg.slice(prefix.length).split(',').filter(Boolean)) disabled.add(feature)
    } else {
      args.push(arg)
    }
  }
  args.push(prefix + [...disabled].join(','))
  const ignoreDefaultArgs = options.ignoreDefaultArgs === true ? true :
    [...new Set([...(options.ignoreDefaultArgs || []), prefix + defaults.join(',')])]
  return { ...options, ignoreDefaultArgs, args }
}
