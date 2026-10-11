const fs = require('fs');
const path = require('path');
const slugify = require('../utils/slugify');

const renameUploadedFile = (nameFields, fallbackName = 'image') => (req, res, next) => {
	if (!req.file) return next();

	const sourcePath = req.file.path;
	const imageName = nameFields
		.map((field) => req.body[field])
		.find((value) => typeof value === 'string' && value.trim());
	const name = slugify(imageName) || fallbackName;
	const extension = path.extname(req.file.filename).toLowerCase();
	const filename = `${name}-${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`;
	const destinationPath = path.join(req.file.destination, filename);

	fs.rename(sourcePath, destinationPath, (err) => {
		if (err) return next(err);
		req.file.filename = filename;
		req.file.path = destinationPath;
		next();
	});
};

module.exports = renameUploadedFile;
