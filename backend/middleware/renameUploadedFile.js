const fs = require('fs');
const path = require('path');
const slugify = require('../utils/slugify');

const renameUploadedFile = (nameFields, fallbackName = 'image') => (req, res, next) => {
	const files = [...new Set([req.file, ...Object.values(req.files || {}).flat()].filter(Boolean))];
	if (files.length === 0) return next();
	const imageName = nameFields
		.map((field) => req.body[field])
		.find((value) => typeof value === 'string' && value.trim());
	const name = slugify(imageName) || fallbackName;
	const cleanup = () => files.forEach((file) => {
		fs.unlink(file.path, (err) => {
			if (err && err.code !== 'ENOENT') console.error(`Không thể dọn ảnh tải lên: ${err.message}`);
		});
	});
	const renameNext = (index) => {
		if (index >= files.length) return next();
		const file = files[index];
		const filename = `${name}-${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.filename).toLowerCase()}`;
		const destinationPath = path.join(file.destination, filename);
		fs.rename(file.path, destinationPath, (err) => {
			if (err) {
				cleanup();
				return next(err);
			}
			file.filename = filename;
			file.path = destinationPath;
			renameNext(index + 1);
		});
	};
	renameNext(0);
};

module.exports = renameUploadedFile;
