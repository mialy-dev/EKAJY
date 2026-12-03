function formatCroppedImage(value) {
  if (!value) return null;
  if (Buffer.isBuffer(value))
    return `data:image/png;base64,${value.toString('base64')}`;
  if (typeof value === 'object' && value.type === 'Buffer' && Array.isArray(value.data))
    return `data:image/png;base64,${Buffer.from(value.data).toString('base64')}`;
  if (typeof value === 'string' && value.startsWith('data:'))
    return value;
  if (typeof value === 'string')
    return `data:image/png;base64,${value}`;
  return null;
}

const getCroppedImage = (plan) => {
  const val = plan.cropped_image || plan.croppedImage || null;
  if (!val) console.warn('[imageHelper] getCroppedImage: image NULL pour plan page', plan.pageNumber || plan.page_number);
  return val;
};

const getCropData = (plan) => {
  if (plan.crop_data) return plan.crop_data;
  if (plan.crop) return JSON.stringify(plan.crop);
  return null;
};

module.exports = { formatCroppedImage, getCroppedImage, getCropData };
