// Кейс подхватывает выбор с основной страницы. Без сохранённой темы CSS учитывает настройки системы.
try {
  const theme = localStorage.getItem('cv-theme');
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.dataset.theme = theme;
  }
} catch {
  // При открытии с диска браузер может запретить доступ к хранилищу.
}
