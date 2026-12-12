import packageMetadata from '../../package.json';

export const packageVersion = packageMetadata.version;
export const releaseLabel = packageVersion.split('-')[1]?.split('.')[0] ?? 'stable';
export const packageName = packageMetadata.name;
