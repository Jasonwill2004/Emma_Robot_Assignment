import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../index';

/**
 * Interface for BabyName attributes
 */
interface BabyNameAttributes {
  id: number;
  name: string;
  sex: string;
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * Interface for BabyName creation attributes (id is optional during creation)
 */
interface BabyNameCreationAttributes extends Optional<BabyNameAttributes, 'id'> {}

/**
 * BabyName model class
 */
class BabyName extends Model<BabyNameAttributes, BabyNameCreationAttributes> implements BabyNameAttributes {
  public id!: number;
  public name!: string;
  public sex!: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

/**
 * Initialize BabyName model
 */
BabyName.init(
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
      validate: {
        notEmpty: true,
      },
    },
    sex: {
      type: DataTypes.STRING(10),
      allowNull: false,
      validate: {
        notEmpty: true,
        isIn: [['M', 'F', 'Male', 'Female']],
      },
    },
  },
  {
    sequelize,
    tableName: 'baby_names',
    timestamps: true,
    indexes: [
      {
        fields: ['name'],
      },
      {
        fields: ['sex'],
      },
    ],
  }
);

export default BabyName;
