import {defineConfig} from '@playwright/test';
// No app server, environment keys, or external network required.
export default defineConfig({testDir:'.',testMatch:'service-worker-browser.spec.js',workers:1,reporter:'list',timeout:12000,globalTimeout:25000,use:{headless:true,trace:'off',screenshot:'off',video:'off'}});
