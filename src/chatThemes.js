const NEUTRAL_THEME = '#30343B';

// One reusable map for chat actions and the user's outgoing message bubbles.
export const CHAT_THEMES = Object.freeze({
  Chelsea: '#034694',
  Arsenal: '#DB0007',
  'Real Madrid': '#FFFFFF',
  'Manchester United': '#DA291C',
  Liverpool: '#C8102E',
  'Manchester City': '#6CABDD',
  'Tottenham Hotspur': '#132257',
  'Atlético Madrid': '#CB3524',
  'Bayern Munich': '#DC052D',
  'Inter Milan': '#0068A8',
  'AC Milan': '#B80000',
  'Akwa United': '#F0B323',
});

export function chatThemeFor(clubName) {
  return CHAT_THEMES[clubName] || NEUTRAL_THEME;
}

function relativeLuminance(hex) {
  const value = hex.replace('#', '');
  const channels = [0, 2, 4].map(index => parseInt(value.slice(index, index + 2), 16) / 255)
    .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function chatTextColor(background) {
  const luminance = relativeLuminance(background);
  const blackContrast = (luminance + 0.05) / 0.05;
  const whiteContrast = 1.05 / (luminance + 0.05);
  return blackContrast >= whiteContrast ? '#000000' : '#FFFFFF';
}
