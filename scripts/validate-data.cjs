const fs = require('fs')
const path = require('path')
const Module = require('module')
const ts = require('typescript')

const root = path.resolve(__dirname, '..')
const dataDir = path.join(root, 'src', 'data')

// 让 Node 直接加载 src/data 下的 TypeScript 模块，避免额外依赖或联网
Module._extensions['.ts'] = function loadTs(module, filename) {
  const source = fs.readFileSync(filename, 'utf8')
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2017,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX
    },
    fileName: filename
  }).outputText
  module._compile(output, filename)
}

const { recipes, recipeMap } = require(path.join(dataDir, 'recipes.ts'))
const { dishImageUrl } = require(path.join(dataDir, 'dishImages.ts'))
const {
  ingredients,
  ingredientMap,
  PANTRY_SEASONING_IDS,
  categoryMeta,
  isPantrySeasoning
} = require(path.join(dataDir, 'ingredients.ts'))

const countBy = (list, getKey) =>
  list.reduce((acc, item) => {
    const key = getKey(item)
    acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})

const avg = (values) => values.reduce((sum, value) => sum + value, 0) / values.length
const round1 = (value) => Math.round(value * 10) / 10
const sortedEntries = (record) =>
  Object.entries(record).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))

const ingredientCounts = recipes.map((recipe) => recipe.ingredients.length)
const stepCounts = recipes.map((recipe) => recipe.steps.length)
const timeBuckets = {
  '≤15min': recipes.filter((recipe) => recipe.totalMinutes <= 15).length,
  '15–30min': recipes.filter((recipe) => recipe.totalMinutes > 15 && recipe.totalMinutes <= 30).length,
  '30–60min': recipes.filter((recipe) => recipe.totalMinutes > 30 && recipe.totalMinutes <= 60).length,
  '>60min': recipes.filter((recipe) => recipe.totalMinutes > 60).length
}

const duplicateIds = Object.entries(countBy(recipes, (recipe) => recipe.id))
  .filter(([, count]) => count > 1)
  .map(([id, count]) => ({ id, count }))
const duplicateNames = Object.entries(countBy(recipes, (recipe) => recipe.name))
  .filter(([, count]) => count > 1)
  .map(([name, count]) => ({ name, count }))

const unknownIngredientRefs = []
for (const recipe of recipes) {
  for (const item of recipe.ingredients) {
    if (!ingredientMap[item.ingredientId]) {
      unknownIngredientRefs.push({ recipeId: recipe.id, ingredientId: item.ingredientId })
    }
  }
}

const zeroMainRecipes = recipes.filter((recipe) => !recipe.ingredients.some((item) => item.isMain))
const allPantryRecipes = recipes.filter(
  (recipe) => recipe.ingredients.length > 0 && recipe.ingredients.every((item) => isPantrySeasoning(item.ingredientId))
)

const validCuisine = new Set(['家常', '川菜', '粤菜', '湘菜', '江浙', '东北', '其他'])
const validDifficulty = new Set([1, 2, 3])
const validImage = new Set([
  'stirfry',
  'braised',
  'stew',
  'steamed-fish',
  'soup',
  'cold-dish',
  'noodles',
  'rice-bowl',
  'egg',
  'tofu',
  'mushroom',
  'breakfast'
])
const invalidCuisine = recipes.filter((recipe) => !validCuisine.has(recipe.cuisine))
const invalidDifficulty = recipes.filter((recipe) => !validDifficulty.has(recipe.difficulty))
const invalidImage = recipes.filter((recipe) => !validImage.has(recipe.image))

// 每菜专属配图（dishImages.ts 由 scripts/dish-images/upload.mjs 生成）
// 空映射 = 管线未运行，仅提示不阻断；非空则要求恰好覆盖全部菜谱且 URL 合法
const imageIdList = Object.keys(dishImageUrl)
const imageUrlPattern = /^https:\/\/.+\.(jpg|jpeg|webp)$/
const invalidImageUrls = Object.entries(dishImageUrl).filter(([, url]) => !imageUrlPattern.test(url))
const duplicateImageEntries = imageIdList.filter((id, index) => imageIdList.indexOf(id) !== index)
const missingImageIds = recipes.filter((recipe) => !dishImageUrl[recipe.id]).map((recipe) => recipe.id)
const extraImageIds = imageIdList.filter((id) => !recipeMap[id])
const dishImageErrors =
  imageIdList.length === 0
    ? []
    : [
        ...invalidImageUrls.map(([id]) => ({ id, url: dishImageUrl[id] })),
        ...duplicateImageEntries.map((id) => ({ id })),
        ...missingImageIds.map((id) => ({ id })),
        ...extraImageIds.map((id) => ({ id })),
      ]

const missingTips = recipes.filter(
  (recipe) => !recipe.tips?.heat || !recipe.tips?.substitute || !recipe.tips?.failure
)
const missingTags = recipes.filter((recipe) => !Array.isArray(recipe.tags) || recipe.tags.length === 0)

const usedIngredientIds = new Set()
for (const recipe of recipes) {
  for (const item of recipe.ingredients) {
    usedIngredientIds.add(item.ingredientId)
  }
}
const unusedIngredients = ingredients.filter((item) => !usedIngredientIds.has(item.id))

const aliasOwners = new Map()
for (const item of ingredients) {
  for (const key of [item.name, ...item.aliases]) {
    if (!aliasOwners.has(key)) aliasOwners.set(key, [])
    aliasOwners.get(key).push(item.id)
  }
}
const aliasConflicts = [...aliasOwners.entries()]
  .filter(([, ids]) => ids.length > 1)
  .map(([key, ids]) => ({ key, ids }))

const timeAudit = recipes
  .map((recipe) => {
    const stepSum = recipe.steps.reduce((sum, step) => sum + step.minutes, 0)
    return {
      id: recipe.id,
      name: recipe.name,
      totalMinutes: recipe.totalMinutes,
      stepMinutes: stepSum,
      gap: recipe.totalMinutes - stepSum
    }
  })
  .sort((a, b) => a.gap - b.gap || a.id.localeCompare(b.id))

// totalMinutes 含备菜时间，因此允许 0–15 分钟的正向差值；
// totalMinutes 小于步骤之和则物理上不可能，必须阻断。
const timeErrors = timeAudit.filter((item) => item.gap < 0)
const timeWarnings = timeAudit.filter((item) => item.gap > 15)
const timePassed = timeAudit.filter((item) => item.gap >= 0 && item.gap <= 15)

const structuralErrors = [
  duplicateIds.length,
  duplicateNames.length,
  unknownIngredientRefs.length,
  zeroMainRecipes.length,
  allPantryRecipes.length,
  invalidCuisine.length,
  invalidDifficulty.length,
  invalidImage.length,
  dishImageErrors.length,
  missingTips.length,
  missingTags.length,
  unusedIngredients.length,
  aliasConflicts.length
].reduce((sum, count) => sum + count, 0)

console.log('=== 菜谱数据校验 ===')
console.log('菜谱总数:', recipes.length)
console.log('recipeMap 键数:', Object.keys(recipeMap).length)
console.log('食材总数:', ingredients.length)
console.log('非调味料食材数:', ingredients.filter((item) => item.category !== 'seasoning').length)
console.log('PANTRY_SEASONING_IDS 数量:', PANTRY_SEASONING_IDS.length)
console.log('食材分类数:', categoryMeta.length)
console.log('食材分类:', sortedEntries(countBy(ingredients, (item) => item.category)).map(([key, count]) => `${key}:${count}`).join(' / '))
console.log('菜系分布:', sortedEntries(countBy(recipes, (recipe) => recipe.cuisine)).map(([key, count]) => `${key} ${count}`).join('、'))
console.log('难度分布:', sortedEntries(countBy(recipes, (recipe) => String(recipe.difficulty))).map(([key, count]) => `${key}:${count}`).join(' / '))
console.log('耗时分布:', Object.entries(timeBuckets).map(([key, count]) => `${key}:${count}`).join(' / '))
console.log('耗时范围:', Math.min(...recipes.map((recipe) => recipe.totalMinutes)), '-', Math.max(...recipes.map((recipe) => recipe.totalMinutes)))
console.log('每菜食材数: min', Math.min(...ingredientCounts), '/ max', Math.max(...ingredientCounts), '/ avg', round1(avg(ingredientCounts)))
console.log('每菜步骤数: min', Math.min(...stepCounts), '/ max', Math.max(...stepCounts), '/ avg', round1(avg(stepCounts)))
console.log('图片枚举分布:', sortedEntries(countBy(recipes, (recipe) => recipe.image)).map(([key, count]) => `${key} ${count}`).join('、'))
console.log('')
console.log('=== 数据健康度 ===')
console.log('重复菜谱 id:', duplicateIds.length, duplicateIds)
console.log('重复菜谱名:', duplicateNames.length, duplicateNames)
console.log('未知 ingredientId 引用:', unknownIngredientRefs.length, unknownIngredientRefs)
console.log('零主料菜谱:', zeroMainRecipes.length, zeroMainRecipes.map((recipe) => recipe.id))
console.log('全豁免调味料菜谱:', allPantryRecipes.length, allPantryRecipes.map((recipe) => recipe.id))
console.log('非法 cuisine:', invalidCuisine.length, invalidCuisine.map((recipe) => recipe.id))
console.log('非法 difficulty:', invalidDifficulty.length, invalidDifficulty.map((recipe) => recipe.id))
console.log('非法 image:', invalidImage.length, invalidImage.map((recipe) => recipe.id))
console.log(
  '专属配图:',
  imageIdList.length === 0
    ? '未生成（管线未运行，使用分类占位图）'
    : `已覆盖 ${imageIdList.length}/${recipes.length}`,
)
if (imageIdList.length > 0 && dishImageErrors.length > 0) {
  console.log('专属配图错误:', dishImageErrors.length)
  invalidImageUrls.forEach(([id, url]) => console.log(`  非法 URL ${id}: ${url}`))
  if (duplicateImageEntries.length > 0) console.log('  重复 id:', duplicateImageEntries.join(','))
  if (missingImageIds.length > 0) {
    console.log('  缺失 id:', missingImageIds.length, missingImageIds.slice(0, 30).join(','), missingImageIds.length > 30 ? '…' : '')
  }
  if (extraImageIds.length > 0) console.log('  多余 id:', extraImageIds.join(','))
}
console.log('tips 三项缺失:', missingTips.length, missingTips.map((recipe) => recipe.id))
console.log('缺 tags:', missingTags.length, missingTags.map((recipe) => recipe.id))
console.log('未被引用食材:', unusedIngredients.length, unusedIngredients.map((item) => item.id))
console.log('别名冲突:', aliasConflicts.length, aliasConflicts)
console.log('')
console.log('=== 时间口径校验（totalMinutes 含备菜）===')
console.log('ERROR（total < 步骤之和）:', timeErrors.length, timeErrors.map((item) => `${item.id}(gap=${item.gap})`))
console.log('WARN（备菜时间 > 15 分钟）:', timeWarnings.length, timeWarnings.map((item) => `${item.id}(gap=+${item.gap})`))
console.log('通过（0 <= gap <= 15）:', timePassed.length)
if (timeErrors.length > 0) {
  for (const item of timeErrors) {
    console.log(`  ERROR ${item.id} ${item.name} total=${item.totalMinutes} steps=${item.stepMinutes} gap=${item.gap}`)
  }
}
if (timeWarnings.length > 0) {
  for (const item of timeWarnings) {
    console.log(`  WARN ${item.id} ${item.name} total=${item.totalMinutes} steps=${item.stepMinutes} gap=+${item.gap}`)
  }
}
console.log('')
console.log('结构性错误总数:', structuralErrors)
console.log('时间口径 ERROR 总数:', timeErrors.length)
console.log('时间口径 WARN 总数:', timeWarnings.length)

if (structuralErrors > 0 || timeErrors.length > 0) {
  process.exitCode = 1
}
