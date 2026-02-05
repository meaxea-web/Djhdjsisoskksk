import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, statSync, copyFileSync, writeFileSync } from 'fs';
import { join, basename, extname } from 'path';
import { createHash } from 'crypto';
import { promisify } from 'util';
import { pipeline } from 'stream';
import { exec } from 'child_process';

const execAsync = promisify(exec);
const pipelineAsync = promisify(pipeline);

// Названия блюд из HTML (порядок = ID)
const menuItems = [
  // ЗАКУСКИ (1-10)
  "Сырные палочки с вишнево-брусничным соусом",
  "Овощные палочки с соусом блю-чис",
  "Батат с трюфельным пармезаном",
  "Гренки с соусом тар-тар",
  "Картофельные дольки",
  "Хашбраун",
  "Луковые кольца",
  "Картофель фри",
  "Острые огурчики",
  "Хрустящий камамбер с ежевичным соусом",
  // СНЕКИ (11-20)
  "Коса копченая",
  "Коса белая",
  "Сухарики тайский перец",
  "Сухарики с томатом и зеленью",
  "Сыр жареный чечел",
  "Палочки кижуча",
  "Фисташки соленые",
  "Мини фуэты халапеньо",
  "Мини фуэты медведь",
  "Мини фуэты марал",
  // ПИЦЦА (21-24)
  "Пицца пепперони",
  "Пицца с грушей и горгонзолой",
  "Пицца с ветчиной и трюфельными грибами",
  "Пицца четыре сыра",
  // МЯСО (25-31)
  "Свинные рёбрышки BBQ",
  "Свинные рёбрышки HOT",
  "Колбаски на гриле",
  "Чикагский хот-дог",
  "Стейк мясника",
  "Стейк стриплойн",
  "Язык говяжий на гриле",
  // БУРГЕРЫ (32-35)
  "Стейк бургер",
  "Бургер «RE в BM»",
  "Бургер с котлетой из мраморной говядины",
  "Фиш бургер",
  // КУРИЦА (36-42)
  "Крылья BBQ",
  "Крылья острые",
  "Наггетсы куриные",
  "Шашлычок куриный",
  "Бульон куриный",
  "Цыпленок на гриле",
  "Шницель с картофельными дольками",
  // РЫБА (43-48)
  "Нежное филе слабосоленой сёмги",
  "Сагудай",
  "Кольца кальмара",
  "Фиш энд чипс",
  "Хрустящие креветки",
  "Креветки отварные",
  // СОУСЫ (49-59)
  "Вишнево-брусничный",
  "Медово-горчичный",
  "Сладкий чили",
  "Чесночный",
  "Тар-тар",
  "Сметанно-трюфельный",
  "Кетчуп",
  "Чипотле",
  "Барбекю",
  "Блю-чис",
  "Сырный"
];

console.log(`[v0] Всего блюд в меню: ${menuItems.length}`);

// Функция для вычисления хеша файла
async function getFileHash(filePath) {
  const hash = createHash('md5');
  const stream = createReadStream(filePath);
  
  return new Promise((resolve, reject) => {
    stream.on('data', data => hash.update(data));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

// Распаковка ZIP
async function unzipArchive(zipPath, destDir) {
  if (!existsSync(destDir)) {
    mkdirSync(destDir, { recursive: true });
  }
  
  try {
    await execAsync(`unzip -o "${zipPath}" -d "${destDir}"`);
    console.log(`[v0] Распакован: ${zipPath} -> ${destDir}`);
  } catch (e) {
    console.error(`[v0] Ошибка распаковки ${zipPath}:`, e.message);
  }
}

// Получить все изображения из директории (рекурсивно)
function getAllImages(dir, images = []) {
  if (!existsSync(dir)) return images;
  
  const files = readdirSync(dir);
  for (const file of files) {
    const fullPath = join(dir, file);
    const stat = statSync(fullPath);
    
    if (stat.isDirectory()) {
      getAllImages(fullPath, images);
    } else if (/\.(jpg|jpeg|png|webp)$/i.test(file)) {
      images.push(fullPath);
    }
  }
  return images;
}

async function main() {
  const baseDir = '/vercel/share/v0-project';
  
  // Пути к архивам
  const namedArchive = join(baseDir, 'готовые белый фон (1).zip');
  const unnamedArchive = join(baseDir, 'dfbb28a71d54d5c742050737cd986f38.zip');
  
  // Папки для распаковки
  const namedDir = join(baseDir, 'temp_named');
  const unnamedDir = join(baseDir, 'temp_unnamed');
  const outputDir = join(baseDir, 'final_dishes');
  
  // Очистка и создание директорий
  await execAsync(`rm -rf "${namedDir}" "${unnamedDir}" "${outputDir}"`).catch(() => {});
  mkdirSync(outputDir, { recursive: true });
  
  // Распаковка архивов
  console.log('\n[v0] === Распаковка архивов ===');
  await unzipArchive(namedArchive, namedDir);
  await unzipArchive(unnamedArchive, unnamedDir);
  
  // Получаем все изображения
  console.log('\n[v0] === Анализ файлов ===');
  const namedImages = getAllImages(namedDir);
  const unnamedImages = getAllImages(unnamedDir);
  
  console.log(`[v0] Файлов с именами (dish-*): ${namedImages.length}`);
  console.log(`[v0] Файлов без имен: ${unnamedImages.length}`);
  
  // Карта хешей для именованных файлов
  const namedHashes = new Map();
  const usedIds = new Set();
  
  // Анализ именованных файлов
  console.log('\n[v0] === Анализ именованных файлов ===');
  for (const imgPath of namedImages) {
    const filename = basename(imgPath);
    const hash = await getFileHash(imgPath);
    namedHashes.set(hash, { path: imgPath, filename });
    
    // Извлекаем ID из имени файла dish-N
    const match = filename.match(/dish-(\d+)/i);
    if (match) {
      usedIds.add(parseInt(match[1]));
    }
    console.log(`[v0] ${filename} -> hash: ${hash.substring(0, 8)}...`);
  }
  
  console.log(`\n[v0] Использованные ID: ${[...usedIds].sort((a, b) => a - b).join(', ')}`);
  
  // Копируем именованные файлы в итоговую папку
  console.log('\n[v0] === Копирование именованных файлов ===');
  for (const imgPath of namedImages) {
    const filename = basename(imgPath);
    // Приводим имя к формату dish-N.jpg
    const match = filename.match(/dish-(\d+)/i);
    if (match) {
      const newName = `dish-${match[1]}.jpg`;
      copyFileSync(imgPath, join(outputDir, newName));
      console.log(`[v0] Скопировано: ${newName}`);
    }
  }
  
  // Анализ неименованных файлов
  console.log('\n[v0] === Анализ неименованных файлов ===');
  const newImages = [];
  let duplicates = 0;
  
  for (const imgPath of unnamedImages) {
    const filename = basename(imgPath);
    const hash = await getFileHash(imgPath);
    
    if (namedHashes.has(hash)) {
      console.log(`[v0] ДУБЛИКАТ: ${filename} == ${namedHashes.get(hash).filename}`);
      duplicates++;
    } else {
      console.log(`[v0] НОВОЕ: ${filename}`);
      newImages.push({ path: imgPath, filename, hash });
    }
  }
  
  console.log(`\n[v0] === Результаты ===`);
  console.log(`[v0] Дубликатов найдено: ${duplicates}`);
  console.log(`[v0] Новых изображений: ${newImages.length}`);
  
  // Определяем недостающие ID
  const missingIds = [];
  for (let i = 1; i <= menuItems.length; i++) {
    if (!usedIds.has(i)) {
      missingIds.push(i);
    }
  }
  console.log(`[v0] Недостающие ID блюд: ${missingIds.join(', ')}`);
  console.log(`[v0] Количество недостающих: ${missingIds.length}`);
  
  // Выводим названия недостающих блюд
  console.log('\n[v0] === Недостающие блюда ===');
  for (const id of missingIds) {
    console.log(`[v0] ID ${id}: ${menuItems[id - 1]}`);
  }
  
  // Выводим новые изображения для ручного сопоставления
  console.log('\n[v0] === Новые изображения для сопоставления ===');
  for (let i = 0; i < newImages.length; i++) {
    console.log(`[v0] ${i + 1}. ${newImages[i].filename}`);
  }
  
  // Создаем отчет
  const report = {
    totalMenuItems: menuItems.length,
    namedImagesCount: namedImages.length,
    unnamedImagesCount: unnamedImages.length,
    duplicatesFound: duplicates,
    newImagesCount: newImages.length,
    usedIds: [...usedIds].sort((a, b) => a - b),
    missingIds: missingIds,
    missingDishes: missingIds.map(id => ({ id, name: menuItems[id - 1] })),
    newImages: newImages.map(img => img.filename)
  };
  
  writeFileSync(join(baseDir, 'dishes_report.json'), JSON.stringify(report, null, 2));
  console.log('\n[v0] Отчет сохранен в dishes_report.json');
}

main().catch(console.error);
