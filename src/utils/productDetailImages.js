export async function appendEmbeddedImages(formData, html) {
  const container = document.createElement('div');
  container.innerHTML = html || '';
  const images = [...container.querySelectorAll('img[src^="data:image/"]')];

  await Promise.all(images.map(async (image, index) => {
    const response = await fetch(image.src);
    const blob = await response.blob();
    const extensions = {
      'image/gif': 'gif',
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };
    const extension = extensions[blob.type];
    if (!extension) throw new Error('Định dạng ảnh trong nội dung không được hỗ trợ');

    formData.append('detail_images', new File([blob], `product-detail-${index}.${extension}`, { type: blob.type }));
    image.src = `__PRODUCT_DETAIL_IMAGE_${index}__`;
  }));

  return container.innerHTML;
}
