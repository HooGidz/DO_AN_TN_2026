# AI-Powered Skin Analysis

This project is a PyTorch-based multi-output regression study developed to predict **18 different skin attributes on a 0–5 scale** from a facial image. The model uses a ResNet-50 backbone pretrained on ImageNet and a custom regression head.

> [!IMPORTANT]
> This project is intended for research and educational purposes only. Its predictions do not constitute a medical diagnosis or treatment recommendation and should not replace an evaluation by a dermatologist.

## Predicted Attributes

- Acne severity, blackheads, and whiteheads
- Open pores and excessive oil
- Skin irritation, sensitivity, and redness
- Fine lines and puffiness around the eyes
- Dark circles and forehead wrinkles
- Skin elasticity and dehydration
- Dark spots, post-acne marks, uneven skin tone, and freckles

## Project Structure

```text
skin_analysis_project/
├── data/
│   ├── labels/                  # Training and validation labels in Excel format
│   └── raw/
│       ├── train/               # Training images
│       ├── valid/               # Validation images
│       └── test/                # Test images
├── models/
│   └── skin_analysis_model.pth  # Trained model weights
├── notebooks/
│   ├── 01_data_preparation.ipynb
│   ├── mae_distribution.png
│   └── model_inference_output.png
├── report.pdf                   # Project report
└── README.md
```

The data directory contains 2,872 training, 812 validation, and 409 test images. The images are organized into `combination`, `dry`, `normal`, and `oily` skin-type directories. According to the notebook output, 150 training and 50 validation records from the label spreadsheets were matched with their original images; the remaining files also include augmented samples.

## Methodology

- **Backbone:** ResNet-50 with ImageNet weights
- **Input:** 224 × 224 RGB image
- **Output:** 18 normalized regression scores
- **Regression head:** `Linear → ReLU → Dropout → Linear → Sigmoid`
- **Loss function:** Feature-weighted mean squared error (Weighted MSE)
- **Data augmentation:** Horizontal flipping, rotation, and brightness and contrast adjustments
- **Training:** 20 epochs on CPU with a batch size of 16

## Results

The feature-level mean absolute error (MAE) on the validation set ranges from approximately **0.65 to 1.25** on the 0–5 scale. The lowest error was observed for `Post-Acne Marks` (0.6485), while the highest error was observed for `Fine Line Around Eyes` (1.2533).

![Feature-level MAE distribution](notebooks/mae_distribution.png)

![Sample model predictions](notebooks/model_inference_output.png)

## Installation

Python 3.10 or later is recommended.

```bash
git clone https://github.com/YOUR_USERNAME/skin-analysis-project.git
cd skin-analysis-project

python -m venv .venv
```

Windows PowerShell:

```powershell
.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install torch torchvision pandas openpyxl numpy matplotlib pillow jupyter
```

macOS/Linux:

```bash
source .venv/bin/activate
python -m pip install --upgrade pip
pip install torch torchvision pandas openpyxl numpy matplotlib pillow jupyter
```

> PyTorch installation depends on your operating system and CUDA version. If you plan to use a GPU, select the appropriate command from the [official PyTorch installation page](https://pytorch.org/get-started/locally/).

## Usage

Start Jupyter Notebook from the project root directory:

```bash
jupyter notebook notebooks/01_data_preparation.ipynb
```

The notebook covers data and label matching, data augmentation, model definition, training, validation, error analysis, model saving, and sample predictions on test images. Because the cells reflect the experimental workflow, verify that the optimizer, loss function, and test transforms are defined when running the notebook from a clean session.

## Trained Model

The trained weights are stored in `models/skin_analysis_model.pth`. The file is approximately 94 MiB, so using Git LFS when uploading it to GitHub is recommended.

```bash
git lfs install
git lfs track "*.pth"
git add .gitattributes
```

When loading the model, use the same `SkinAnalyzerModel` architecture defined in the notebook:

```python
model = SkinAnalyzerModel(num_features=18)
state_dict = torch.load(
    "models/skin_analysis_model.pth",
    map_location="cpu",
    weights_only=True,
)
model.load_state_dict(state_dict)
model.eval()
```

## Data Privacy and Licensing

This repository contains facial images. Before publishing the project publicly, make sure that you have the necessary permissions to use, redistribute, and publicly share the images. If the permission status is unclear, do not upload the `data/raw/` directory to GitHub; instead, document how authorized users can obtain the dataset.

No software or data license has been specified for this repository yet. Add an appropriate `LICENSE` file to clarify reuse conditions. Note that the dataset license may be separate from the software license.

## Detailed Report

For more information about the model design, training process, and evaluation, see [`report.pdf`](report.pdf).
