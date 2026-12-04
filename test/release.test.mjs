// Release consistency: versions, changelog heading, compare links, and the
// release tag. A missing tag is skipped unless REQUIRE_TAG=1. The tag is
// checked against the commit it points at, not against HEAD, so later commits
// on main do not fail a release that is already tagged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const versionPattern = /^\d+\.\d+\.\d+$/;

function readText(name) {
  return readFileSync(join(root, name), 'utf8');
}

function readVersion(name) {
  let parsed;
  try {
    parsed = JSON.parse(readText(name));
  } catch (err) {
    assert.fail(`${name} is not JSON (${err.message})`);
  }
  const version = parsed.version;
  assert.equal(typeof version, 'string', `${name} version is missing`);
  return version;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isRealDate(ymd) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function changelogHeadings(text) {
  const headings = [];
  const lines = text.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^## \[([^\]]+)\](?: - (\d{4}-\d{2}-\d{2}))?\s*$/.exec(lines[index]);
    if (match) headings.push({ index, id: match[1], date: match[2] || '', raw: lines[index] });
  }
  return { lines, headings };
}

function git(args) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function tagCommit(tag) {
  try {
    return git(['rev-parse', '--verify', '--quiet', `${tag}^{}`]);
  } catch {
    return '';
  }
}

function showAt(commit, path) {
  try {
    return git(['show', `${commit}:${path}`]);
  } catch (err) {
    const detail = `${err.stderr || err.message}`.trim();
    assert.fail(`tag commit ${commit} has no readable ${path} (${detail})`);
  }
}

const packageVersion = readVersion('package.json');
const manifestVersion = readVersion('manifest.json');
const changelog = readText('CHANGELOG.md');
const { lines, headings } = changelogHeadings(changelog);
const releaseTag = `v${packageVersion}`;
const taggedCommit = versionPattern.test(packageVersion) ? tagCommit(releaseTag) : '';
const requireTag = process.env.REQUIRE_TAG === '1';

test('package.json and manifest.json versions match X.Y.Z', () => {
  assert.equal(
    packageVersion,
    manifestVersion,
    `version mismatch: package.json ${packageVersion}, manifest.json ${manifestVersion}`,
  );
  assert.match(
    packageVersion,
    versionPattern,
    `version ${packageVersion} is not X.Y.Z (package.json ${packageVersion}, manifest.json ${manifestVersion})`,
  );
});

test('Unreleased is empty and the next heading is the package version', () => {
  const unreleased = headings.find((heading) => heading.id === 'Unreleased');
  assert.ok(
    unreleased,
    `CHANGELOG.md has no ## [Unreleased] heading (package.json ${packageVersion}, manifest.json ${manifestVersion})`,
  );
  const next = headings.find((heading) => heading.index > unreleased.index);
  assert.ok(
    next,
    `CHANGELOG.md has no release heading after ## [Unreleased] (package.json ${packageVersion})`,
  );
  const body = lines.slice(unreleased.index + 1, next.index).join('\n').trim();
  assert.equal(
    body,
    '',
    `## [Unreleased] is not empty before ## [${next.id}] (package.json ${packageVersion}): ${JSON.stringify(body)}`,
  );
  assert.equal(
    next.id,
    packageVersion,
    `CHANGELOG heading ## [${next.id}] does not match package.json ${packageVersion} (manifest.json ${manifestVersion})`,
  );
  assert.ok(
    isRealDate(next.date),
    `CHANGELOG heading ## [${next.id}] - ${next.date || '(no date)'} is not a real YYYY-MM-DD (package.json ${packageVersion})`,
  );
});

test('compare links use the previous heading and this version', () => {
  const versionIndex = headings.findIndex((heading) => heading.id === packageVersion);
  assert.notEqual(
    versionIndex,
    -1,
    `CHANGELOG.md has no ## [${packageVersion}] heading (manifest.json ${manifestVersion})`,
  );
  const previous = headings.slice(versionIndex + 1).find((heading) => versionPattern.test(heading.id));
  assert.ok(
    previous,
    `CHANGELOG.md has no previous X.Y.Z heading after ## [${packageVersion}]`,
  );

  const unreleasedLink = linkTarget(changelog, 'Unreleased');
  const versionLink = linkTarget(changelog, packageVersion);
  const unreleasedExpected = `compare/v${packageVersion}...HEAD`;
  const versionExpected = `compare/v${previous.id}...v${packageVersion}`;
  assert.match(
    unreleasedLink,
    new RegExp(`/${escapeRegExp(unreleasedExpected)}$`),
    `[Unreleased] compare link is ${unreleasedLink || '(missing)'}, expected to end with ${unreleasedExpected} (package.json ${packageVersion}, previous ${previous.id})`,
  );
  assert.match(
    versionLink,
    new RegExp(`/${escapeRegExp(versionExpected)}$`),
    `[${packageVersion}] compare link is ${versionLink || '(missing)'}, expected to end with ${versionExpected} (previous heading ${previous.id})`,
  );
});

test('tag v<version> matches that commit’s versions and changelog heading', { skip: taggedCommit || requireTag ? false : `tag ${releaseTag} is absent` }, () => {
  assert.ok(
    taggedCommit,
    `tag ${releaseTag} is required (REQUIRE_TAG=1) but does not exist (package.json ${packageVersion}, manifest.json ${manifestVersion})`,
  );
  const taggedPackage = JSON.parse(showAt(taggedCommit, 'package.json')).version;
  const taggedManifest = JSON.parse(showAt(taggedCommit, 'manifest.json')).version;
  const taggedChangelog = showAt(taggedCommit, 'CHANGELOG.md');
  assert.equal(
    taggedPackage,
    packageVersion,
    `tag ${releaseTag} (${taggedCommit}) package.json version ${taggedPackage} does not match ${packageVersion} (manifest.json at tag is ${taggedManifest})`,
  );
  assert.equal(
    taggedManifest,
    packageVersion,
    `tag ${releaseTag} (${taggedCommit}) manifest.json version ${taggedManifest} does not match ${packageVersion} (package.json at tag is ${taggedPackage})`,
  );
  const heading = changelogHeadings(taggedChangelog).headings.find((item) => item.id === packageVersion);
  assert.ok(
    heading && isRealDate(heading.date),
    `tag ${releaseTag} (${taggedCommit}) CHANGELOG has no ## [${packageVersion}] - YYYY-MM-DD heading (found ${heading ? heading.raw : 'none'}; package.json at tag ${taggedPackage}, manifest.json at tag ${taggedManifest})`,
  );
});

function linkTarget(text, id) {
  const match = new RegExp(`^\\[${escapeRegExp(id)}\\]:\\s*(\\S+)`, 'm').exec(text);
  return match ? match[1] : '';
}
